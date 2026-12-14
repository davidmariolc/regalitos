import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "**/integration/**",
  forbidOnly: !!process.env.CI,
  webServer: [
    { command: "node e2e/supabase.mjs", url: "http://127.0.0.1:3101" },
    {
      env: {
        SITE_URL: baseURL,
        VERCEL_ENV: "",
        SUPABASE_URL: "http://127.0.0.1:3101",
        SUPABASE_PUBLISHABLE_KEY: "test-publishable",
        SUPABASE_SECRET_KEY: "test-secret",
        RESEND_API_KEY: "",
        RESERVATION_MAILPIT_URL: "",
        POSTHOG_PROJECT_TOKEN: "",
        SENTRY_DSN: "",
      },
      command: "pnpm start --hostname 127.0.0.1 --port 3100",
      url: baseURL,
    },
  ],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], locale: "es-PE" } },
    { name: "mobile", use: { ...devices["Pixel 7"], locale: "en-US" } },
  ],
});
