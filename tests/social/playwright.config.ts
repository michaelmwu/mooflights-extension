import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "activation.spec.ts",
  globalSetup: "./setup.ts",
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" } },
  ],
});
