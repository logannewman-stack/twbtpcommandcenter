import { expect, test } from "@playwright/test";
import { copyProblems, db, signIn, signInLink } from "./helpers";

const JENNA = "jenna.morales@example.com"; // The Leadership Legacy
const LEAH = "leah@example.com";

test("nothing inside is visible before signing in", async ({ page, request }) => {
  await page.goto("/lounge/library");
  await expect(page).toHaveURL(/\/lounge\/login$/);
  const res = await request.get("/lounge/login");
  expect(res.headers()["x-robots-tag"]).toContain("noindex");
  const feed = await request.get("/lounge/calendar.ics?token=nope");
  expect(feed.status()).toBe(404);
  // The site's own address opens into the Lounge, and the setup checklist says nothing private.
  const root = await request.get("/", { maxRedirects: 0 });
  expect(root.status()).toBe(307);
  expect(root.headers()["location"]).toMatch(/\/lounge$/);
  const status = await (await request.get("/lounge/api/status")).text();
  expect(status).toContain("[ready]   Database: Connected.");
  expect(status).not.toMatch(/@|postgres:|secret-0123/);
  await page.goto("/lounge/privacy");
  await expect(page.getByRole("heading", { name: "Your privacy, in plain words." })).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.goto("/lounge/login");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.goto("/lounge/auth/verify?token=nope");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
});

test("a sign in link works once", async ({ page, browser }) => {
  const link = await signInLink(JENNA);
  await page.goto(link);
  await page.waitForURL(/\/lounge$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jenna");

  const other = await browser.newPage();
  await other.goto(link);
  await expect(other.getByText("Let's get you a fresh link.")).toBeVisible();
  await other.close();
});

test("every room opens at 390px and follows the copy rules", async ({ page }) => {
  await signIn(page, JENNA);
  const rooms = ["/", "/library", "/blueprint", "/year", "/table", "/table/ask", "/table/heart", "/wall", "/wall?tab=gratitude", "/wall?tab=progress", "/book-club", "/meet", "/me"];
  for (const room of rooms) {
    const res = await page.goto(`/lounge${room === "/" ? "" : room}`);
    expect(res?.status(), room).toBe(200);
    await expect(page.locator("h1").first(), room).toBeVisible();
    const text = await page.locator("body").innerText();
    expect(copyProblems(text), room).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${room} scrolls sideways`).toBeLessThanOrEqual(1);
  }
});

test("on a tablet and a laptop no page is wider than the window, and each has one heading", async ({ browser }) => {
  const [post] = await db<{ id: string }[]>`select id from posts where room = 'ask' and not hidden and not anonymous limit 1`;
  const rounds: [string, string[]][] = [
    [JENNA, ["", "/library", "/blueprint", "/year", "/table", `/table/post/${post.id}`, "/wall", "/wall?tab=gratitude", "/wall?tab=progress", "/book-club", "/meet", "/me", "/weeks"]],
    [LEAH, ["/desk", "/desk/women", "/desk/weeks", "/desk/people", "/desk/courses", "/rooms", "/private"]],
  ];
  await Promise.all(
    rounds.map(async ([who, pages]) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await signIn(page, who);
      for (const path of pages) {
        await page.goto(`/lounge${path}`);
        await expect(page.locator("h1"), `${path} has one heading`).toHaveCount(1);
        for (const width of [1280, 1100, 960, 768]) {
          await page.setViewportSize({ width, height: 900 });
          const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(extra, `${path} scrolls sideways at ${width}`).toBeLessThanOrEqual(1);
        }
      }
      await page.close();
    }),
  );
});

test("an anonymous post never reaches another woman's browser with a name", async ({ page }) => {
  const [post] = await db<{ id: string; first_name: string; last_name: string }[]>`
    select p.id, m.first_name, m.last_name from posts p join members m on m.id = p.member_id where p.anonymous limit 1`;
  expect(post).toBeTruthy();
  await signIn(page, JENNA);
  for (const path of [`/lounge/table/post/${post.id}`, "/lounge/table/heart", "/lounge/table"]) {
    await page.goto(path);
    const html = await page.content(); // includes the data sent for the page, not only what shows
    const body = await page.locator("body").innerText();
    expect(body).not.toContain(`${post.first_name} ${post.last_name[0]}.`);
    expect(html).not.toContain(post.last_name);
  }
  await page.goto(`/lounge/table/post/${post.id}`);
  await expect(page.getByText("A friend at the Table").first()).toBeVisible();
});

test("practice tools are for The Leadership Legacy and The Concierge Year", async ({ page }) => {
  const [becoming] = await db<{ email: string }[]>`select email from members where level = 'becoming' and status = 'active' limit 1`;
  await signIn(page, becoming.email);
  await page.goto("/lounge/library");
  await expect(page.getByText("The Becoming Book Club").first()).toBeVisible();
  await expect(page.getByText("The Leadership Code")).toHaveCount(0);
  await page.context().clearCookies();

  await signIn(page, JENNA);
  await page.goto("/lounge/library");
  await expect(page.getByText("The Leadership Code").first()).toBeVisible();
});

test("the Book Club calendar fills in only after Count me in", async ({ page, request }) => {
  const [m] = await db<{ id: string; email: string; calendar_token: string }[]>`
    select id, email, calendar_token from members m where role = 'member' and status = 'active'
      and not exists (select 1 from book_club b where b.member_id = m.id and b.opted_in) limit 1`;
  const before = await (await request.get(`/lounge/book-club.ics?token=${m.calendar_token}`)).text();
  expect(before).not.toContain("BEGIN:VEVENT");
  const main = await (await request.get(`/lounge/calendar.ics?token=${m.calendar_token}`)).text();
  expect(main.match(/UID:session-2027-\d\d@/g)).toHaveLength(12);

  await signIn(page, m.email);
  await page.goto("/lounge/book-club");
  const sw = page.getByRole("switch", { name: /count me in/i });
  await sw.check();
  await expect(sw).toBeChecked();
  await expect
    .poll(async () => (await (await request.get(`/lounge/book-club.ics?token=${m.calendar_token}`)).text()).includes("BEGIN:VEVENT"))
    .toBe(true);
});

test("just before a session she is told it is starting, and a link Leah adds late appears by itself", async ({ page }) => {
  const [was] = await db<{ month: number; session_at: Date; join_link: string | null }[]>`
    select month, session_at, join_link from months where session_at > now() order by session_at limit 1`;
  const [fallback] = await db<{ value: unknown }[]>`select value from settings where key = 'default_join_link'`;
  try {
    await db`update months set session_at = now() + interval '10 minutes', join_link = null where month = ${was.month}`;
    await db`update settings set value = ${db.json("")} where key = 'default_join_link'`;
    await page.clock.install();
    await signIn(page, JENNA);
    const next = page.locator(".countdown").first();
    await expect(next).toHaveText("Starting soon");
    await expect(page.getByText("Your join button appears right here the moment Leah adds the link.").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Join the session" })).toHaveCount(0);

    await db`update months set join_link = 'https://example.com/room' where month = ${was.month}`;
    await page.clock.fastForward(31_000);
    await expect(page.getByRole("link", { name: "Join the session" }).first()).toHaveAttribute("href", "https://example.com/room");

    await db`update months set session_at = now() - interval '5 minutes' where month = ${was.month}`;
    await page.reload();
    await expect(next).toHaveText("Happening now");
  } finally {
    await db`update months set session_at = ${was.session_at}, join_link = ${was.join_link} where month = ${was.month}`;
    if (fallback) await db`update settings set value = ${db.json(fallback.value as never)} where key = 'default_join_link'`;
  }
});

test("what she adds to the Wall is on her screen, whichever tab she added it from", async ({ page }) => {
  await signIn(page, JENNA);
  const line = `A slow breakfast, ${Date.now()}`;
  await page.goto("/lounge/wall");
  await page.getByRole("button", { name: "Add to the Celebration Wall" }).click();
  await page.getByText("A gratitude", { exact: true }).click();
  await page.getByLabel("One thing you're grateful for").fill(line);
  await page.getByRole("button", { name: "Add it" }).click();
  await page.waitForURL(/\/lounge\/wall\?tab=gratitude$/);
  await expect(page.getByText(line)).toBeVisible();
  await expect(page.getByRole("link", { name: "Gratitude" })).toHaveAttribute("aria-current", "page");
  // Opening the form again starts on the tab she is looking at.
  await page.getByRole("button", { name: "Add to the Celebration Wall" }).click();
  await expect(page.getByLabel("One thing you're grateful for")).toBeVisible();
  await db`delete from wall_items where body = ${line}`;
});

test("Leah's Desk is Leah's alone", async ({ page }) => {
  await signIn(page, JENNA);
  const res = await page.goto("/lounge/desk");
  expect(page.url().endsWith("/lounge/desk") && res?.status() === 200).toBe(false);
  await page.goto("/lounge/desk/women");
  await expect(page).not.toHaveURL(/\/desk\/women/);
  await page.context().clearCookies();

  await signIn(page, LEAH);
  await page.goto("/lounge/desk");
  await expect(page.getByRole("heading", { name: "Everything you need to care for the twenty." })).toBeVisible();
  await expect(page.getByText("The twenty", { exact: true })).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);

  // Everyone's year, and a woman's year without the notes she kept to herself.
  await page.getByRole("link", { name: "See everyone's year" }).click();
  await expect(page.getByRole("heading", { name: "How the twenty are doing." })).toBeVisible();
  const [jenna] = await db<{ id: string }[]>`select id from members where email = ${JENNA}`;
  const kept = `A note Jenna keeps to herself ${Date.now()}`;
  await db`insert into notes (member_id, month, body, shared_with_leah) values (${jenna.id}, 1, ${kept}, false)`;
  await page.goto(`/lounge/desk/women/${jenna.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jenna's year.");
  expect(await page.content()).not.toContain(kept);
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  expect((await page.goto("/lounge/desk/women/not-a-woman"))?.status()).toBe(404);
});

test("works with a keyboard alone", async ({ page }) => {
  await signIn(page, JENNA);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to the page" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  // Every control we can tab to, through to the end of the page, has a visible focus outline.
  const seen: string[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { end: true, ok: true, name: "" };
      const s = getComputedStyle(el);
      const name = `${el.tagName} ${el.textContent?.trim().slice(0, 30)}`;
      return { end: false, ok: s.outlineStyle !== "none" && s.outlineWidth !== "0px", name };
    });
    if (focus.end) break;
    expect(focus.ok, `focus outline on ${focus.name}`).toBe(true);
    seen.push(focus.name);
  }
  expect(seen.length, seen.join(" | ")).toBeGreaterThanOrEqual(8);
});

test("the Concierge Year's private line reaches only Leah", async ({ page }) => {
  const [priya] = await db<{ id: string; email: string }[]>`select id, email from members where first_name = 'Priya' and level = 'concierge'`;
  const note = `A quiet note for Leah ${Date.now()}`;

  // Another level does not have a line.
  await signIn(page, JENNA);
  await page.goto("/lounge/private");
  await expect(page).toHaveURL(/\/lounge$/);
  await page.context().clearCookies();

  // A Concierge woman writes to Leah.
  await signIn(page, priya.email);
  await page.goto("/lounge/private");
  await expect(page.getByRole("heading", { name: "Just you and Leah." })).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.getByLabel("Your note to Leah").fill(note);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(note)).toBeVisible();
  await page.context().clearCookies();

  // Leah sees it waiting, opens it, and it is marked read.
  await signIn(page, LEAH);
  await page.goto("/lounge/private");
  await expect(page.getByText("Priya Shah").first()).toBeVisible();
  await page.goto(`/lounge/private/${priya.id}`);
  await expect(page.getByText(note)).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  const [row] = await db<{ read_at: Date | null }[]>`select read_at from private_messages where member_id = ${priya.id} and body = ${note}`;
  expect(row.read_at).not.toBeNull();
});

test("the preview pass lets only Leah's team in, without email", async ({ page }) => {
  const PASS = "e2e-only-preview-pass-0123456789";
  // Each try starts on a fresh page, so an earlier answer can't be mistaken for this one.
  const tryPass = async (email: string, pass: string) => {
    await page.goto("/lounge/auth/pass");
    await page.getByLabel("Your email").fill(email);
    await page.getByLabel("Preview pass").fill(pass);
    await page.getByRole("button", { name: "Come on in" }).click();
  };
  await page.goto("/lounge/auth/pass");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  // A member, even with the right pass, is turned away; so is the team with the wrong one.
  await tryPass("jenna.morales@example.com", PASS);
  await expect(page.locator("form [role=alert]")).toContainText("don't match");
  await tryPass("sam.team@example.org", "a wrong pass that is long enough to count");
  await expect(page.locator("form [role=alert]")).toContainText("don't match");
  // The second person in ADMIN_EMAIL gets in and sees Leah's Desk.
  await tryPass("sam.team@example.org", PASS);
  await expect(page).toHaveURL(/\/lounge$/);
  await page.goto("/lounge/desk");
  await expect(page.getByRole("heading", { name: "Everything you need to care for the twenty." })).toBeVisible();
  await expect(page.getByText("Sample women are in the Lounge")).toBeVisible();
});


test("she is asked about the tour at her first sign in, and again later if she has never taken it", async ({ page }) => {
  const state = async () =>
    (await db<{ tour_taken_at: Date | null; tour_asked_at: Date | null; tour_asks: number }[]>`
      select tour_taken_at, tour_asked_at, tour_asks from members where lower(email) = ${JENNA}`)[0];
  const arrive = async () => {
    await page.reload();
    await expect(page.locator("main h1").first()).toBeVisible();
  };

  // Her first sign in: a question, not a tour that starts by itself.
  await db`update members set tour_seen_at = null, tour_taken_at = null, tour_asked_at = null, tour_asks = 0 where lower(email) = ${JENNA}`;
  await signIn(page, JENNA);
  const tour = page.getByRole("dialog");
  await expect(tour).toBeVisible();
  await expect(tour.getByRole("heading")).toHaveText("Welcome in, Jenna.");
  await expect(tour).toContainText("Would you like a tour?");
  await expect(tour).toContainText("It's in Get to Know Me whenever you'd like it.");
  expect(copyProblems(await tour.innerText())).toEqual([]);

  // Not now: it steps aside and stays aside for a few days.
  await tour.getByRole("button", { name: "Not now" }).click();
  await expect(tour).toBeHidden();
  await expect.poll(async () => (await state()).tour_asks).toBe(1);
  expect((await state()).tour_taken_at).toBeNull();
  await arrive();
  await expect(tour).toBeHidden();
  // Before the first gathering, Leah's welcome note stands in for the month greeting instead of repeating it.
  await expect(page.getByRole("region", { name: "A welcome from Leah" })).toContainText("Nothing here is due");
  await expect(page.locator(".page-lede")).toHaveCount(0);

  // A few days on she has still never taken it, so the next time she opens the site it asks again.
  await db`update members set tour_asked_at = now() - interval '4 days' where lower(email) = ${JENNA}`;
  await arrive();
  await expect(tour).toBeVisible();
  await expect(tour.getByRole("heading")).toHaveText("Would you like the tour, Jenna?");
  expect(copyProblems(await tour.innerText())).toEqual([]);

  // Yes: each stop opens its room behind the card and lists what she can do there.
  await tour.getByRole("button", { name: "Yes, show me around" }).click();
  await expect(tour).toContainText("1 of");
  await expect(tour.getByRole("heading")).toHaveText("Welcome");
  await expect(tour.getByRole("listitem").first()).toContainText("This Week from Leah");
  await expect(tour.getByRole("listitem").nth(1)).toContainText("Next gathering");
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour.getByRole("heading")).toHaveText("Your month");
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/lounge\/library$/);
  await expect(tour.getByRole("heading")).toHaveText("The Library");
  expect(await tour.getByRole("listitem").count()).toBeGreaterThanOrEqual(2);
  expect(copyProblems(await tour.innerText())).toEqual([]);
  await tour.getByRole("button", { name: "Back" }).click();
  await tour.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/lounge$/);

  // Closed before the end: that is one more not now, never a tour taken.
  await tour.getByRole("button", { name: "Close the tour" }).click();
  await expect(tour).toBeHidden();
  await expect.poll(async () => (await state()).tour_asks).toBe(2);
  expect((await state()).tour_taken_at).toBeNull();

  // After three not nows it stops asking, however long it has been.
  await db`update members set tour_asks = 3, tour_asked_at = now() - interval '30 days' where lower(email) = ${JENNA}`;
  await arrive();
  await expect(tour).toBeHidden();

  // It is always there in Get to Know Me. Taken to its last stop, it counts as taken.
  await page.goto("/lounge/me?tour=1");
  await expect(tour).toBeVisible();
  await expect(page).toHaveURL(/\/lounge\/me$/);
  await expect(tour).toContainText("A look around");
  await tour.getByRole("button", { name: "Show me around" }).click();
  const seen: string[] = [];
  for (let i = 0; i < 30 && (await tour.getByRole("button", { name: "Next" }).isVisible()); i++) {
    seen.push(await tour.getByRole("heading").innerText());
    expect(copyProblems(await tour.innerText())).toEqual([]);
    await tour.getByRole("button", { name: "Next" }).click();
  }
  for (const room of ["Welcome", "The Library", "My Blueprint", "My Year", "The Table", "The Celebration Wall", "Book Club", "Meet the Twenty", "My Room", "Get to Know Me"]) {
    expect(seen, room).toContain(room);
  }
  await expect(tour.getByRole("heading")).toHaveText("That's every room.");
  expect(copyProblems(await tour.innerText())).toEqual([]);
  await expect.poll(async () => (await state()).tour_taken_at).not.toBeNull();
  await tour.getByRole("button", { name: "Start here" }).click();
  await expect(tour).toBeHidden();
  await expect(page).toHaveURL(/\/lounge$/);

  // Taken: it never asks again, even with the count and the clock wiped.
  await db`update members set tour_asks = 0, tour_asked_at = null where lower(email) = ${JENNA}`;
  await arrive();
  await expect(tour).toBeHidden();
});

test("a woman who has been in for a while and never took the tour is offered it when she next opens the site", async ({ page }) => {
  // She met the first version of the tour weeks ago and set it aside; nothing since.
  const RACHEL = "rachel.kim@example.com";
  const [was] = await db<{ tour_seen_at: Date | null; tour_taken_at: Date | null }[]>`
    select tour_seen_at, tour_taken_at from members where lower(email) = ${RACHEL}`;
  await db`update members set tour_seen_at = now() - interval '40 days', tour_taken_at = null, tour_asked_at = null, tour_asks = 0
           where lower(email) = ${RACHEL}`;
  try {
    await signIn(page, RACHEL);
    const tour = page.getByRole("dialog");
    await expect(tour).toBeVisible();
    await expect(tour.getByRole("heading")).toHaveText("Would you like the tour, Rachel?");
    await expect(tour.getByRole("button", { name: "Yes, show me around" })).toBeVisible();
    await expect(tour.getByRole("button", { name: "Not now" })).toBeVisible();
    expect(copyProblems(await tour.innerText())).toEqual([]);
    // Escape is a not now too.
    await page.keyboard.press("Escape");
    await expect(tour).toBeHidden();
    await expect.poll(async () => (await db`select tour_asks from members where lower(email) = ${RACHEL}`)[0].tour_asks).toBe(1);
  } finally {
    await db`update members set tour_seen_at = ${was.tour_seen_at}, tour_taken_at = coalesce(${was.tour_taken_at}, now()), tour_asked_at = null, tour_asks = 0
             where lower(email) = ${RACHEL}`;
  }
});
