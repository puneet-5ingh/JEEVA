import { defineConfig } from "@playwright/test";

// Run with: npx playwright test -c playwright.e2e.config.ts
// Nothing is hardcoded here. Credentials come only from environment variables you set yourself.
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  reporter: [["list"]],
});
