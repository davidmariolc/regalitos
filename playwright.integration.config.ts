import { defineConfig, devices } from "@playwright/test";

import settings from "./e2e/integration/settings.json" with { type: "json" };

const site = new URL(settings.site);

export default defineConfig({
  testDir: "./e2e/integration",
  forbidOnly: !!process.env.CI,
  timeout: 75_000,
  workers: 1,
  webServer: {
    command: `pnpm start --hostname ${site.hostname} --port ${site.port}`,
    url: site.origin,
  },
  use: { baseURL: site.origin },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
