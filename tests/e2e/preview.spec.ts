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
  // The sample women have taken the tour, so its offer never covers the preview.
  await expect(page.getByRole("dialog")).toBeHidden();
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

  await page.getByRole("region", { name: "About this preview" }).getByRole("link", { name: /^Leah/ }).click();
  await expect(page).toHaveURL(/\/lounge\/private$/);
  await expect(page.getByText("Priya Shah").first()).toBeVisible();
  await page.goto("/lounge/desk");
  await expect(page.getByRole("heading", { name: "Everything you need to care for the twenty." })).toBeVisible();
  await expect(page.getByText("Sample women are in the Lounge")).toHaveCount(0);
  await expect(page.getByText("someone.real")).toHaveCount(0);
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
});

test("Leah sees everyone's year, and never a note a woman kept to herself", async ({ page }) => {
  const kept = "Home for dinner four nights a week by March"; // Jenna's own note, in the sample women
  await page.goto("/lounge/preview/leah?to=/desk/women");
  await expect(page.getByRole("heading", { name: "How the twenty are doing." })).toBeVisible();
  await expect(page.locator("a.pr-row")).toHaveCount(20);
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.getByRole("link", { name: "Concierge Year", exact: true }).click();
  await expect(page.locator("a.pr-row")).toHaveCount(3);

  // One woman's whole year: what she shared, and nothing she kept.
  await page.goto("/lounge/desk/women");
  await page.locator("a.pr-row", { hasText: "Jenna Morales" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jenna's year.");
  await expect(page.getByText("Settling in")).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  expect(await page.content()).not.toContain(kept);
  await page.goto("/lounge/desk/women");
  await page.locator("a.pr-row", { hasText: "Maria Santos" }).click();
  await expect(page.getByText("The breathing practice is helping")).toBeVisible();
  await expect(page.getByText("Shared with you").first()).toBeVisible();

  // Jenna sees her own year, her kept note included, and not Leah's view of everyone.
  await page.goto("/lounge/preview/jenna?to=/year");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your year, so far.");
  await expect(page.getByText(kept)).toBeVisible();
  await expect(page.getByText("Just for you").first()).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.goto("/lounge/desk/women");
  await expect(page).not.toHaveURL(/\/desk\/women/);
});

test("a link made by one preview server opens on another", async ({ page }) => {
  const other = "http://localhost:3102"; // a second server, with its own database (see playwright.config.ts)
  await page.goto("/lounge/preview/leah?to=/desk/women");
  const her = await page.locator("a.pr-row", { hasText: "Jenna Morales" }).getAttribute("href");
  await page.goto(`${other}${her}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jenna's year.");

  await page.goto("/lounge/table");
  const post = await page.locator('a[href*="/lounge/table/post/"]').first().getAttribute("href");
  expect((await page.goto(`${other}${post}`))?.status()).toBe(200);
  await expect(page.getByText("This room isn't here")).toHaveCount(0);

  await page.goto("/lounge/meet");
  const card = await page.locator('a[href*="/lounge/meet/"]').first().getAttribute("href");
  expect((await page.goto(`${other}${card}`))?.status()).toBe(200);
});

test("every room opens in the preview at 390px", async ({ page }) => {
  await page.goto("/lounge/preview/jenna");
  for (const room of ["/", "/library", "/blueprint", "/year", "/table", "/wall", "/book-club", "/meet", "/me"]) {
    const res = await page.goto(`/lounge${room === "/" ? "" : room}`);
    expect(res?.status(), room).toBe(200);
    await expect(page.locator("main h1").first(), room).toBeVisible();
    expect(copyProblems(await page.locator("body").innerText()), room).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${room} scrolls sideways`).toBeLessThanOrEqual(1);
  }
  // And Leah's two views of the year.
  await page.goto("/lounge/preview/leah?to=/desk/women");
  await page.locator("a.pr-row").first().click();
  await expect(page.locator("main h1").first()).toContainText("year");
  for (const url of [page.url(), "/lounge/desk/women"]) {
    await page.goto(url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${url} scrolls sideways`).toBeLessThanOrEqual(1);
  }
});

test("the preview shows a course client and Leah's courses", async ({ page }) => {
  // Kelly takes Leah's courses without being in the Lounge: she sees only her courses.
  await page.goto("/lounge/preview/kelly");
  await expect(page).toHaveURL(/\/lounge\/courses$/);
  await expect(page.getByRole("heading", { name: "Welcome, Kelly." })).toBeVisible();
  await expect(page.getByRole("link", { name: "The Table" })).toHaveCount(0);
  await page.goto("/lounge/table");
  await expect(page).toHaveURL(/\/lounge\/courses$/);
  await page.getByRole("link", { name: "Keep going" }).click();
  await expect(page.getByText(/Lesson 2 of 4/)).toBeVisible();
  for (const url of ["/lounge/courses", "/lounge/courses/sample-calm-mornings", page.url(), "/lounge/account"]) {
    await page.goto(url);
    await expect(page.locator("main h1").first(), url).toBeVisible();
    expect(copyProblems(await page.locator("body").innerText()), url).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${url} scrolls sideways`).toBeLessThanOrEqual(1);
  }
  // Maria's level doesn't have the sample course; Jenna's does.
  await page.goto("/lounge/preview/maria?to=/courses/sample-calm-mornings");
  await expect(page.getByText("This room isn't here")).toBeVisible();
  await page.goto("/lounge/preview/jenna?to=/courses");
  await expect(page.getByText("Calm Mornings, Steady Days").first()).toBeVisible();
  // Leah's course builder and her People page.
  for (const url of ["/lounge/preview/leah?to=/desk/courses", "/lounge/desk/people"]) {
    await page.goto(url);
    await expect(page.locator("main h1").first(), url).toBeVisible();
    expect(copyProblems(await page.locator("body").innerText()), url).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${url} scrolls sideways`).toBeLessThanOrEqual(1);
  }
  await page.goto("/lounge/desk/courses");
  await page.getByRole("link", { name: /Calm Mornings, Steady Days/ }).click();
  await expect(page.getByRole("heading", { name: "Calm Mornings, Steady Days" })).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "the course editor scrolls sideways").toBeLessThanOrEqual(1);
});

test("Leah's team sees the Desk, but not the private lines or notes shared with Leah", async ({ page }) => {
  await page.goto("/lounge/preview/sam?to=/desk");
  await expect(page).toHaveURL(/\/lounge\/desk$/);
  await expect(page.getByRole("heading", { name: "Everything you need to care for the twenty." })).toBeVisible();
  await expect(page.getByText("Notes shared with you")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Private lines", exact: true })).toHaveCount(0);
  // The private lines send the team back to the Desk.
  await page.goto("/lounge/private");
  await expect(page).toHaveURL(/\/lounge\/desk$/);
  // People and invitations shows the team, but only Leah can change it.
  await page.goto("/lounge/desk/people");
  await expect(page.getByText("Leah\u2019s team", { exact: true })).toBeVisible();
  await expect(page.getByText(/stay hers alone/)).toBeVisible();
  await expect(page.getByText("Add someone to your team")).toHaveCount(0);
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
});
