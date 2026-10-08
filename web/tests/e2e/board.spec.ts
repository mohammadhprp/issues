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

test("board page loads with status columns", async ({ page }) => {
  await login(page);
  await page.goto(
    `/w/${DEMO_WORKSPACE}/projects/${DEMO_PROJECT}/board`,
  );

  await expect(page).toHaveURL(/\/board$/);

  // Project-local navigation rail.
  await expect(
    page.getByRole("navigation", { name: "Project navigation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Board", exact: true }),
  ).toBeVisible();

  // At least one of the default workflow columns should render.
  await expect(page.locator("body")).toContainText(
    /Backlog|Todo|In Progress|In Review|Done/,
    { timeout: 15_000 },
  );
});
