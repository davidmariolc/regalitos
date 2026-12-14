import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3102";

export default defineConfig({
  testDir: "./e2e/integration",
  forbidOnly: !!process.env.CI,
  timeout: 75_000,
  workers: 1,
  webServer: {
    command: "pnpm start --hostname 127.0.0.1 --port 3102",
    url: baseURL,
  },
  use: { baseURL },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
