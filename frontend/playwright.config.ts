import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: process.env.CRM_E2E_URL || "http://localhost:3000",
    launchOptions: process.env.CRM_E2E_CHROMIUM
      ? { executablePath: process.env.CRM_E2E_CHROMIUM }
      : undefined,
  },
});
