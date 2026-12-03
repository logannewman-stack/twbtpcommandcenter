import { expect, test } from "@playwright/test";
import { copyProblems } from "./helpers";

// The open preview: the same build with no database, as the live site runs until one is connected.
// Anyone comes straight in, sees the sample women, and can switch who they see it as.
test.use({ baseURL: "http://localhost:3101" });

test("anyone can walk into the preview without signing in", async ({ page, request }) => {
  await page.goto("/lounge/library");
  await expect(page).toHaveURL(/\/lounge\/library$/);
  await page.goto("/lounge");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jenna");
  const bar = page.getByRole("region", { name: "About this preview" });
  await expect(bar).toContainText("February 10, 2027");
  await expect(bar.getByRole("link", { name: /Jenna/ })).toHaveAttribute("aria-current", "true");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);

  // The sign in pages step aside, and the setup checklist says it is a preview.
  await page.goto("/lounge/login");
  await expect(page).toHaveURL(/\/lounge\/?$/);
  expect((await request.get("/lounge/auth/pass")).status()).toBe(404);
  const status = await request.get("/lounge/api/status");
  expect(status.status()).toBe(200);
  expect(await status.text()).toContain("Preview mode");
  // Only a page inside the Lounge can follow a switch.
  const away = await request.get("/lounge/preview/leah?to=//elsewhere.example", { maxRedirects: 0 });
  expect(away.headers()["location"]).toBe("/lounge");
});

test("the preview bar shows each woman's view, and Leah's", async ({ page }) => {
  // Maria, in The Becoming Year, has no practice tools.
  await page.goto("/lounge/preview/maria?to=/library");
  await expect(page).toHaveURL(/\/lounge\/library$/);
  await expect(page.getByText("The Becoming Book Club").first()).toBeVisible();
  await expect(page.getByText("The Leadership Code")).toHaveCount(0);

  // Priya writes on her private line, and Leah sees it.
  const note = `A note from the preview ${Date.now()}`;
  await page.getByRole("region", { name: "About this preview" }).getByRole("link", { name: /Priya/ }).click();
  await page.goto("/lounge/private");
  await expect(page.getByRole("heading", { name: "Just you and Leah." })).toBeVisible();
  await page.getByLabel("Your note to Leah").fill(note);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(note)).toBeVisible();

  await page.getByRole("region", { name: "About this preview" }).getByRole("link", { name: /Leah/ }).click();
  await expect(page).toHaveURL(/\/lounge\/private$/);
  await expect(page.getByText("Priya Shah").first()).toBeVisible();
  await page.goto("/lounge/desk");
  await expect(page.getByRole("heading", { name: "Everything you need to care for the twenty." })).toBeVisible();
  await expect(page.getByText("Sample women are in the Lounge")).toHaveCount(0);
  await expect(page.getByText("someone.real")).toHaveCount(0);
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
});

test("every room opens in the preview at 390px", async ({ page }) => {
  await page.goto("/lounge/preview/jenna");
  for (const room of ["/", "/library", "/blueprint", "/table", "/wall", "/book-club", "/meet", "/me"]) {
    const res = await page.goto(`/lounge${room === "/" ? "" : room}`);
    expect(res?.status(), room).toBe(200);
    await expect(page.locator("main h1").first(), room).toBeVisible();
    expect(copyProblems(await page.locator("body").innerText()), room).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${room} scrolls sideways`).toBeLessThanOrEqual(1);
  }
});
