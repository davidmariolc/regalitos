import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import settings from "./settings.json" with { type: "json" };

const { site, api, mailpit, mailSecret } = settings;
const workdir = mkdtempSync(join(tmpdir(), "regalitos-ci-"));
const projectId = basename(workdir).toLowerCase();
const processGroup = process.platform !== "win32";
const supabaseEnv = {
  ...process.env,
  SUPABASE_TELEMETRY_DISABLED: "1",
  SUPABASE_STACK: undefined,
};

let commandProcess;
let interrupted = false;

function interrupt(signal, exitCode) {
  if (interrupted) {
    return;
  }
  interrupted = true;
  process.exitCode = exitCode;
  if (commandProcess?.pid) {
    if (processGroup) {
      try {
        process.kill(-commandProcess.pid, signal);
      } catch (error) {
        if (error.code !== "ESRCH") {
          throw error;
        }
      }
    } else {
      commandProcess.kill(signal);
    }
  }
}

process.on("SIGINT", () => interrupt("SIGINT", 130));
process.on("SIGTERM", () => interrupt("SIGTERM", 143));

async function run(command, args, { env, stdout = "inherit", cleanup } = {}) {
  if (interrupted && !cleanup) {
    throw new Error("Integration tests interrupted");
  }
  const child = spawn(command, args, {
    detached: processGroup,
    env,
    stdio: ["ignore", stdout, "inherit"],
  });
  commandProcess = child;
  let output = "";
  child.stdout?.setEncoding("utf8").on("data", (chunk) => {
    output += chunk;
  });
  try {
    const [code, signal] = await once(child, "close");
    if (code !== 0) {
      throw new Error(
        `${command} ${args.join(" ")} exited with ${signal ?? code}`
      );
    }
    return output;
  } finally {
    commandProcess = undefined;
  }
}

function supabase(args, options = {}) {
  return run(
    "npx",
    ["--yes", "supabase@3.6.0", "--workdir", workdir, ...args],
    {
      env: supabaseEnv,
      ...options,
    }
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
      api: { port: Number(new URL(api).port), auto_expose_new_tables: false },
      db: { port: 55_322, shadow_port: 55_320, major_version: 17 },
      local_smtp: { port: Number(new URL(mailpit).port) },
      auth: {
        site_url: site,
        enable_signup: false,
        email: { enabled: true },
      },
    })
  );

  await supabase(
    [
      "start",
      "-x",
      "studio,postgres-meta,edge-runtime,logflare,vector,supavisor,imgproxy",
    ],
    // The CLI prints the instance's test keys in its startup summary.
    { stdout: "ignore" }
  );
  await supabase(["test", "db"]);
  await supabase([
    "db",
    "query",
    "--file",
    join(process.cwd(), "e2e/integration/seed.sql"),
  ]);
  const credentials = JSON.parse(
    await supabase(["status", "-o", "json"], { stdout: "pipe" })
  );

  if (!(credentials.PUBLISHABLE_KEY && credentials.SECRET_KEY)) {
    throw new Error("Supabase did not supply local test keys");
  }

  await run(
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
      env: {
        ...process.env,
        SITE_URL: site,
        VERCEL_ENV: "",
        SUPABASE_URL: api,
        SUPABASE_PUBLISHABLE_KEY: credentials.PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: credentials.SECRET_KEY,
        RESERVATION_MAILPIT_URL: mailpit,
        RESERVATION_MAIL_SECRET: mailSecret,
        RESEND_API_KEY: "",
        RESERVATION_EMAIL_FROM: "",
        POSTHOG_PROJECT_TOKEN: "",
        ANALYTICS_CRON_SECRET: "",
        SENTRY_DSN: "",
      },
    }
  );
} catch (error) {
  if (!interrupted) {
    process.exitCode = 1;
    process.stderr.write(`${error.message}\n`);
  }
} finally {
  try {
    await supabase(["stop", "--no-backup"], { cleanup: true });
  } finally {
    rmSync(workdir, { recursive: true, force: true });
  }
}
