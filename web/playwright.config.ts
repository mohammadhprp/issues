/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright configuration for the Issues web app.
 *
 * Playwright is intentionally NOT a dependency of `web/package.json`; run it
 * ad hoc with `pnpm dlx`:
 *
 *   pnpm dlx @playwright/test install chromium
 *   E2E_BASE_URL=http://localhost:3000 pnpm dlx @playwright/test test
 *
 * The suite points at an already-running stack (web + API). Specs skip
 * themselves when the app is unreachable, so the command is safe to run locally.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never" }]]
    : [["list"]],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
