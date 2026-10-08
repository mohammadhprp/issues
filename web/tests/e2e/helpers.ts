/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import { test, expect } from "@playwright/test";

/** Base URL of the running web app. */
export const E2E_BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/** Base URL of the running API (used for the health probe). */
export const E2E_API_URL = process.env.E2E_API_URL ?? "http://localhost:8080";

/** Seeded demo account (created by `make seed`). */
export const DEMO_EMAIL = process.env.E2E_EMAIL ?? "ada@acme.test";
export const DEMO_PASSWORD = process.env.E2E_PASSWORD ?? "password123";
export const DEMO_WORKSPACE = process.env.E2E_WORKSPACE ?? "acme";
export const DEMO_PROJECT = process.env.E2E_PROJECT ?? "ENG";

/**
 * Probe the web app and API; skip the current test when either is unreachable.
 * Call this from `test.beforeEach` so the whole file skips cleanly when the
 * stack is not running.
 */
export async function requireApp(page) {
  let webOk = false;
  let apiOk = false;

  try {
    const res = await page.request.get(E2E_BASE_URL, { timeout: 5000 });
    webOk = res.status() < 500;
  } catch {
    webOk = false;
  }

  try {
    const res = await page.request.get(`${E2E_API_URL}/healthz`, {
      timeout: 5000,
    });
    apiOk = res.ok();
  } catch {
    apiOk = false;
  }

  test.skip(!webOk, `Web app not reachable at ${E2E_BASE_URL}`);
  test.skip(!apiOk, `API not reachable at ${E2E_API_URL}`);
}

/** Sign in with the seeded demo account and wait for the workspace shell. */
export async function login(page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(DEMO_EMAIL);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/w\//, { timeout: 20_000 });
}

/** Clear the session cookie without depending on a logout button. */
export async function logout(page) {
  await page.context().clearCookies();
}

export { test, expect };
