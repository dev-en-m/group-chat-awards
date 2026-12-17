import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./smoke",
  timeout: 45_000,
  reporter: "list",
  use: {
    baseURL: process.env.SMOKE_URL ?? "http://localhost:3000",
    channel: "chrome",
  },
  projects: [{ name: "smoke", testMatch: /.*\.spec\.ts/ }],
});
