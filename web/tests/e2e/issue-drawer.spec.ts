/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import {
  test,
  expect,
  requireApp,
  login,
  DEMO_WORKSPACE,
  DEMO_PROJECT,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await requireApp(page);
});

test("issue drawer deep-link loads", async ({ page }) => {
  await login(page);

  // Seeded epic — ENG-1 exists after `make seed`.
  await page.goto(
    `/w/${DEMO_WORKSPACE}/projects/${DEMO_PROJECT}/issues/ENG-1`,
  );

  await expect(page).toHaveURL(/ENG-1/);
  await expect(page.getByText("ENG-1").first()).toBeVisible({
    timeout: 15_000,
  });

  // The detail opens in a right-side drawer/dialog when supported.
  await expect.soft(page.getByRole("dialog")).toBeVisible({ timeout: 10_000 });
});
