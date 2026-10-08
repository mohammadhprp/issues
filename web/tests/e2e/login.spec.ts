/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import { test, expect, requireApp } from "./helpers";

test.beforeEach(async ({ page }) => {
  await requireApp(page);
});

test("login page renders", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /create an account/i }),
  ).toBeVisible();
});

test("register page renders", async ({ page }) => {
  await page.goto("/register");

  await expect(
    page.getByRole("heading", { name: /create your account/i }),
  ).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /create account/i }),
  ).toBeVisible();
});
