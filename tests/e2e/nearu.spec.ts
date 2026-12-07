import { expect, test } from "@playwright/test";

test("the home page loads and offers a location prompt", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /what's around you/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restaurant" })).toBeVisible();
});

test("the places api answers with a places array", async ({ request }) => {
  const response = await request.get("/api/places?lat=-15.3875&lng=28.3228&radius=5000");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(Array.isArray(body.places)).toBeTruthy();
  expect(typeof body.count).toBe("number");
});

test("a live listing renders its name and a contact action", async ({ page }) => {
  const response = await page.request.get("/api/places?lat=-15.3875&lng=28.3228&radius=50000");
  const body = await response.json();
  const places = body.places ?? [];
  test.skip(places.length === 0, "no live listings seeded yet");
  const first = places[0];
  await page.goto("/p/" + first.slug);
  await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
  await expect(page.getByRole("link", { name: "Claim this place" })).toBeVisible();
});

test("the admin area redirects to the login page when signed out", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /nearu admin/i })).toBeVisible();
});
