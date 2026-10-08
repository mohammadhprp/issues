/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import {
  test,
  expect,
  requireApp,
  login,
  logout,
  DEMO_WORKSPACE,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await requireApp(page);
});

test("register creates a session and lands in the app", async ({ page }) => {
  const unique = `e2e-${Date.now()}@acme.test`;

  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Tester");
  await page.getByLabel("Email").fill(unique);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: /create account/i }).click();

  // A brand-new user has no workspace, so the app routes to `/w`.
  await page.waitForURL(/\/w/, { timeout: 20_000 });
  await expect(page).toHaveURL(/\/w/);
});

test("login with the seeded demo user reaches the workspace", async ({
  page,
}) => {
  await login(page);
  await expect(page).toHaveURL(new RegExp(`/w/${DEMO_WORKSPACE}`));

  // The session cookie is what actually authenticates requests.
  const cookies = await page.context().cookies();
  const session = cookies.find((c) => /session/i.test(c.name));
  expect(session).toBeTruthy();

  await logout(page);
});
