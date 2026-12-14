import { defineConfig, devices } from "@playwright/test";

import settings from "./e2e/integration/settings.json" with { type: "json" };

export default defineConfig({
  testDir: "./e2e/integration",
  forbidOnly: !!process.env.CI,
  timeout: 75_000,
  workers: 1,
  use: { baseURL: settings.site },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
