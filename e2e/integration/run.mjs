import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const workdir = mkdtempSync(join(tmpdir(), "regalitos-ci-"));
const projectId = basename(workdir).toLowerCase();
const site = "http://127.0.0.1:3102";
const api = "http://127.0.0.1:55321";
const mailpit = "http://127.0.0.1:55324";
const supabaseEnv = {
  ...process.env,
  SUPABASE_TELEMETRY_DISABLED: "1",
  SUPABASE_STACK: undefined,
};

function supabase(args, options = {}) {
  return execFileSync(
    "npx",
    ["--yes", "supabase@3.6.0", "--workdir", workdir, ...args],
    { stdio: "inherit", env: supabaseEnv, ...options }
  );
}

try {
  const directory = join(workdir, "supabase");
  cpSync("supabase/migrations", join(directory, "migrations"), {
    recursive: true,
  });
  cpSync("supabase/tests", join(directory, "tests"), { recursive: true });
  writeFileSync(
    join(directory, "config.jsonc"),
    JSON.stringify({
      project_id: projectId,
      api: { port: 55_321, auto_expose_new_tables: false },
      db: { port: 55_322, shadow_port: 55_320, major_version: 17 },
      local_smtp: { port: 55_324 },
      auth: {
        site_url: site,
        enable_signup: false,
        email: { enabled: true },
      },
    })
  );

  supabase(
    [
      "start",
      "-x",
      "studio,postgres-meta,edge-runtime,logflare,vector,supavisor,imgproxy",
    ],
    // The CLI prints the instance's test keys in its startup summary.
    { stdio: ["ignore", "ignore", "inherit"] }
  );
  supabase(["test", "db"]);
  supabase([
    "db",
    "query",
    "--file",
    join(process.cwd(), "e2e/integration/seed.sql"),
  ]);
  const credentials = JSON.parse(
    supabase(["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    })
  );

  if (!(credentials.PUBLISHABLE_KEY && credentials.SECRET_KEY)) {
    throw new Error("Supabase did not supply local test keys");
  }

  execFileSync(
    "pnpm",
    [
      "exec",
      "playwright",
      "test",
      "--config",
      "playwright.integration.config.ts",
      ...process.argv.slice(2),
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        SITE_URL: site,
        VERCEL_ENV: "",
        SUPABASE_URL: api,
        SUPABASE_PUBLISHABLE_KEY: credentials.PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: credentials.SECRET_KEY,
        RESERVATION_MAILPIT_URL: mailpit,
        RESERVATION_MAIL_SECRET: "local-integration",
        RESEND_API_KEY: "",
        RESERVATION_EMAIL_FROM: "",
        POSTHOG_PROJECT_TOKEN: "",
        ANALYTICS_CRON_SECRET: "",
        SENTRY_DSN: "",
      },
    }
  );
} finally {
  try {
    supabase(["stop", "--no-backup"]);
  } finally {
    rmSync(workdir, { recursive: true, force: true });
  }
}
