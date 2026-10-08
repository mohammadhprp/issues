/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import { test, expect, requireApp, login, DEMO_WORKSPACE } from "./helpers";

test.beforeEach(async ({ page }) => {
  await requireApp(page);
});

test("workspace navigation shell loads", async ({ page }) => {
  await login(page);
  await page.goto(`/w/${DEMO_WORKSPACE}`);

  // Global sidebar navigation (spec §5).
  for (const label of [
    "Home",
    "My Work",
    "Inbox",
    "Teams",
    "Projects",
    "Reports",
    "Wiki",
  ]) {
    await expect(
      page.getByRole("link", { name: label, exact: true }).first(),
    ).toBeVisible();
  }

  await expect(page.getByText("Acme Software").first()).toBeVisible();
});
