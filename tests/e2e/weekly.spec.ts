import { expect, test } from "@playwright/test";
import { importWeeklyNotes, WEEKLY_NOTES_SETTING } from "../../src/lib/setup/weekly-import";
import { addDays, formatIsoDay, weekOf } from "../../src/lib/time";
import { SAMPLE_WEEKLY_NOTES, TEST_WEEK_TITLE } from "../fixtures/weekly-notes";
import { copyProblems, db, signIn } from "./helpers";

// This Week from Leah. Every word in these weeks is made up for the tests.
const JENNA = "jenna.morales@example.com";
const LEAH = "leah@example.com";

const tzOf = async (email: string) => (await db<{ time_zone: string }[]>`select time_zone from members where lower(email) = ${email}`)[0].time_zone;

type Words = { title: string; note: string; one: string; question: string; line: string; session?: string | null };
const words = (which: string): Words => ({
  title: `${TEST_WEEK_TITLE}: ${which}`,
  note: `A made up note for ${which}.\n\nIts second paragraph.`,
  one: `One made up thing for ${which}.`,
  question: `A made up question for ${which}?`,
  line: `A made up line for ${which}.`,
});
async function putWeek(week: string, w: Words) {
  await db`
    insert into weekly_questions (week_of, body, title, note, one_thing, line, session, book, blueprint_pages)
    values (${week}, ${w.question}, ${w.title}, ${w.note}, ${w.one}, ${w.line}, ${w.session ?? null}, 'A Made Up Book', 'Made Up Pages')
    on conflict (week_of) do update set body = excluded.body, title = excluded.title, note = excluded.note, one_thing = excluded.one_thing,
      line = excluded.line, session = excluded.session, book = excluded.book, blueprint_pages = excluded.blueprint_pages, edited_at = null`;
}

/** Put back whatever these tests touched: their own weeks go, and a week that was here before keeps only its question. */
async function tidy() {
  await db`delete from weekly_questions where title like ${TEST_WEEK_TITLE + "%"} and body like 'A made up question%'`;
  await db`update weekly_questions set title = null, note = null, one_thing = null, line = null, session = null, month = null, theme = null, season = null,
             book = null, blueprint_pages = null, edited_at = null where title like ${TEST_WEEK_TITLE + "%"}`;
  await db`delete from settings where key = ${WEEKLY_NOTES_SETTING}`;
}
test.beforeAll(async () => {
  await tidy();
  // Nobody here is asked about the tour, so its card never sits over the page being read.
  await db`update members set tour_seen_at = coalesce(tour_seen_at, now()), tour_taken_at = coalesce(tour_taken_at, now()) where email like '%@example.com'`;
});
test.afterAll(tidy);

test("the deploy loads Leah's file of weekly notes once, never posts a question twice, and leaves her own changes alone", async ({ request }) => {
  const [launch] = await db<{ body: string }[]>`select body from weekly_questions where week_of = '2027-01-11'`;
  expect(launch.body).toBeTruthy();

  const first = await importWeeklyNotes(db, SAMPLE_WEEKLY_NOTES);
  expect(first).toMatchObject({ weeks: 4, first: "2027-01-11", last: "2027-09-20", added: 3, filled: 1, kept: 0, questionsKept: 1, unreadable: 0, sessionWeeks: 2, sessionsMatched: 2, otherGatherings: 1 });

  const rows = await db<{ week_of: string; body: string; title: string; note: string; session: string | null; month: number }[]>`
    select to_char(week_of, 'YYYY-MM-DD') as week_of, body, title, note, session, month from weekly_questions where title like ${TEST_WEEK_TITLE + "%"} order by week_of`;
  expect(rows.map((r) => r.week_of)).toEqual(["2027-01-11", "2027-03-01", "2027-03-22", "2027-09-20"]);
  // The launch week keeps the question that was already posted, and gains its note. One row, one question.
  expect(rows[0].body).toBe(launch.body);
  expect(rows[0].note).toBe("A made up note, with a comma in it.");
  expect((await db`select 1 from weekly_questions where week_of = '2027-01-11'`).length).toBe(1);
  // A session week follows the calendar, so its words are not copied; another gathering keeps its own.
  expect(rows[2].session).toBeNull();
  expect(rows[3].session).toBe("Workshop Thursday, September 23, Pier Sixty-Six");
  expect(rows.map((r) => r.month)).toEqual([1, 3, 3, 9]);

  // The same file again (every deploy) does nothing.
  expect(await importWeeklyNotes(db, SAMPLE_WEEKLY_NOTES)).toBeNull();

  // Leah changes a week by hand. A new version of the file then leaves that week exactly as she has it.
  await db`update weekly_questions set title = ${TEST_WEEK_TITLE + ": changed by hand"}, edited_at = now() where week_of = '2027-03-01'`;
  const again = await importWeeklyNotes(db, SAMPLE_WEEKLY_NOTES.replace("Another made up line.", "A newer made up line.").replace("A third made up line.", "A newer third line."));
  expect(again).toMatchObject({ weeks: 4, added: 0, filled: 3, kept: 1 });
  const [byHand] = await db<{ title: string; line: string }[]>`select title, line from weekly_questions where week_of = '2027-03-01'`;
  expect(byHand).toEqual({ title: `${TEST_WEEK_TITLE}: changed by hand`, line: "Another made up line." });
  const [refreshed] = await db<{ line: string }[]>`select line from weekly_questions where week_of = '2027-03-22'`;
  expect(refreshed.line).toBe("A newer third line.");

  // The status page reports counts and dates, never a word of a note.
  const status = await (await request.get("/lounge/api/status")).text();
  expect(status).toMatch(/This Week from Leah: \d+ weeks have a note/);
  expect(status).toContain("changed by hand in Leah's Desk");
  expect(status).not.toContain("made up");
  await tidy();
});

test("Welcome shows this week's note from Leah, reads well on a phone, and never a week still to come", async ({ page }) => {
  const tz = await tzOf(JENNA);
  const week = weekOf(new Date(), tz);
  const now = words("this very week");
  const before = words("the week before");
  const next = words("a week still to come");
  await putWeek(week, { ...now, session: "A made up gathering on Thursday" });
  await putWeek(addDays(week, -7), before);
  await putWeek(addDays(week, 7), next);

  await signIn(page, JENNA);
  const card = page.locator(".week-card");
  await expect(card.locator(".week-name")).toHaveText("This Week from Leah");
  await expect(card.getByRole("heading", { name: now.title })).toBeVisible();
  await expect(card.locator(".week-note p")).toHaveText(["A made up note for this very week.", "Its second paragraph."]);
  await expect(card.getByText("One thing, if you'd like")).toBeVisible();
  await expect(card.getByText(now.one)).toBeVisible();
  await expect(card.locator(".week-line")).toHaveText(now.line);
  // Another gathering that week shows as Leah wrote it, with no button to join.
  await expect(card.locator(".week-gathering")).toContainText("A made up gathering on Thursday");
  await expect(card.locator(".week-gathering a, .week-gathering button")).toHaveCount(0);
  // A small label above the title: the month, the season, and the theme when the month has one.
  await expect(card.locator(".week-kicker")).toContainText("·");
  // It comes before the next gathering and everything else on the page.
  const order = await page.evaluate(() => {
    const a = document.querySelector(".week-card");
    const b = document.querySelector(".gathering");
    return a && b ? Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
  });
  expect(order).toBe(true);

  // Nothing to complete: no boxes to tick, no dates due, nothing counted.
  await expect(card.locator("input, [role=checkbox], progress")).toHaveCount(0);
  const text = await card.innerText();
  expect(copyProblems(text)).toEqual([]);
  expect(text).not.toMatch(/\bdue\b|streak|complete/i);

  // 390 pixels wide: the card fits, and nothing makes the page scroll sideways.
  const box = await card.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // A week still to come is nowhere on Welcome, and nowhere under Past weeks.
  await expect(page.locator("main")).not.toContainText(next.title);
  await card.getByRole("link", { name: /Past weeks/ }).click();
  await expect(page).toHaveURL(/\/lounge\/weeks$/);
  await expect(page.getByRole("heading", { name: "Past weeks." })).toBeVisible();
  const earlier = page.locator(".week-card", { hasText: before.title });
  await expect(earlier.locator(".week-name")).toHaveText(`Week of ${formatIsoDay(addDays(week, -7))}`);
  await expect(earlier.getByText("Asked at the Table that week")).toBeVisible();
  await expect(earlier.getByText(before.question)).toBeVisible();
  await expect(page.locator("main")).not.toContainText(next.title);
  await expect(page.locator("main")).not.toContainText(now.title);
  expect(copyProblems(await page.locator("main").innerText())).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // The Table: this week's question from Leah is pinned above the posts on a phone.
  await page.goto("/lounge/table");
  const pinned = page.locator(".question-card--top");
  await expect(pinned).toBeVisible();
  await expect(pinned).toContainText("This week's question from Leah");
  await expect(pinned).toContainText(now.question);
  await expect(page.locator(".question-card--side")).toBeHidden();
  await expect(page.locator("main")).not.toContainText(next.question);
});

test("the month's book shows only to a woman who said yes to Book Club, and a session week shows the gathering with its join button", async ({ page }) => {
  const tz = await tzOf(JENNA);
  const week = weekOf(new Date(), tz);
  await putWeek(week, words("this very week"));
  const [other] = await db<{ email: string }[]>`
    select m.email from members m where m.role = 'member' and m.status = 'active' and m.email like '%@example.com'
      and not exists (select 1 from book_club b where b.member_id = m.id) order by m.email limit 1`;
  expect(other).toBeTruthy();

  // The session is moved into this week for a moment, to see the card on a session week.
  const [january] = await db<{ session_at: Date }[]>`select session_at from months where month = 1`;
  const soon = new Date(Date.now() + 2 * 3_600_000);
  try {
    await db`update months set session_at = ${soon} where month = 1`;
    await signIn(page, JENNA);
    const card = page.locator(".week-card");
    await expect(card.getByText("Book Club this month")).toBeVisible();
    await expect(card.getByText("A Made Up Book")).toBeVisible();
    await expect(card.getByText("In your Blueprint")).toBeVisible();
    // Only when the session is still inside this week (it is two hours from now, so not on a Sunday night).
    if (weekOf(soon, tz) === week) {
      await expect(card.locator(".week-gathering")).toContainText("We gather this week");
      await expect(card.locator(".week-gathering")).toContainText(/join/i);
    }
    await page.context().clearCookies();
    await signIn(page, other.email);
    const hers = page.locator(".week-card");
    await expect(hers.getByRole("heading", { name: `${TEST_WEEK_TITLE}: this very week` })).toBeVisible();
    await expect(hers.getByText("Book Club this month")).toHaveCount(0);
    await expect(hers.getByText("A Made Up Book")).toHaveCount(0);
  } finally {
    await db`update months set session_at = ${january.session_at} where month = 1`;
  }
});

test("Leah changes a week and swaps two from her Desk, and the women see it at once", async ({ page }) => {
  const tz = await tzOf(LEAH);
  const week = weekOf(new Date(), tz);
  const lastWeek = addDays(week, -7);
  const now = words("this very week");
  const before = words("the week before");
  await putWeek(week, now);
  await putWeek(lastWeek, before);

  await signIn(page, LEAH);
  await page.goto("/lounge/desk");
  await page.getByRole("link", { name: "This Week from Leah" }).first().click();
  await expect(page).toHaveURL(/\/lounge\/desk\/weeks$/);
  await expect(page.getByRole("heading", { name: "A note for every Monday." })).toBeVisible();
  expect(copyProblems(await page.locator("main header").innerText())).toEqual([]);

  // This week is open and ready to change.
  const mine = page.locator(`#week-${week}`);
  await expect(mine.locator("details")).toHaveAttribute("open", "");
  await expect(mine.getByText("This week", { exact: true })).toBeVisible();
  await mine.getByLabel("Title").fill(`${TEST_WEEK_TITLE}: Leah changed it`);
  await mine.getByLabel("Your line").fill("A made up line Leah changed.");
  await mine.getByRole("button", { name: "Save this week" }).click();
  await expect(page.locator(".toaster")).toContainText("Saved. It is on Welcome and at the Table now.");
  const [saved] = await db<{ title: string; line: string; body: string; edited: boolean }[]>`
    select title, line, body, edited_at is not null as edited from weekly_questions where week_of = ${week}`;
  expect(saved).toEqual({ title: `${TEST_WEEK_TITLE}: Leah changed it`, line: "A made up line Leah changed.", body: now.question, edited: true });
  await expect(mine.getByText("Changed by hand")).toBeVisible();

  // A week needs its title, note and question.
  await mine.getByLabel("Question for the Table").fill(" ");
  await mine.getByRole("button", { name: "Save this week" }).click();
  await expect(mine.locator("[role=alert]")).toContainText("Write the question for the Table first.");
  await page.reload();

  // Swap this week with last week: the words trade places, the dates stay.
  await page.getByText("Swap two weeks").click();
  const swap = page.locator("details", { hasText: "Swap two weeks" });
  await swap.locator('select[name="a"]').selectOption(week);
  await swap.locator('select[name="b"]').selectOption(lastWeek);
  await swap.getByRole("button", { name: "Swap them" }).click();
  await expect(page.locator(".toaster")).toContainText(`Swapped the weeks of ${formatIsoDay(week)} and ${formatIsoDay(lastWeek)}.`);
  const after = await db<{ week_of: string; title: string; body: string }[]>`
    select to_char(week_of, 'YYYY-MM-DD') as week_of, title, body from weekly_questions where week_of in (${week}, ${lastWeek}) order by week_of`;
  expect(after).toEqual([
    { week_of: lastWeek, title: `${TEST_WEEK_TITLE}: Leah changed it`, body: now.question },
    { week_of: week, title: before.title, body: before.question },
  ]);
  // Her form for this week now starts from the swapped words, so a save can't put the old ones back.
  await expect(page.locator(`#week-${week}`).getByLabel("Title")).toHaveValue(before.title);

  // Loading the year's file from her Desk: new weeks come in, and the two she just changed stay hers.
  const loader = page.locator("details", { hasText: "Load the year's file" });
  await loader.locator("summary").click();
  await loader.locator('input[type="file"]').setInputFiles({ name: "weekly.csv", mimeType: "text/csv", buffer: Buffer.from("\uFEFF" + SAMPLE_WEEKLY_NOTES, "utf8") });
  await loader.getByRole("button", { name: "Load the file" }).click();
  await expect(loader.locator("[role=status]")).toContainText("Loaded: 4 weeks, January 11 through September 20.");
  await expect(loader.locator("[role=status]")).toContainText("Session weeks: 2 of 2 match the calendar");
  expect(await loader.locator("[role=status]").innerText()).not.toContain("made up");
  expect((await db`select 1 from weekly_questions where title like ${TEST_WEEK_TITLE + "%"} and week_of in ('2027-01-11', '2027-03-01', '2027-03-22', '2027-09-20')`).length).toBe(4);
  const [mineStill] = await db<{ title: string }[]>`select title from weekly_questions where week_of = ${week}`;
  expect(mineStill.title).toBe(before.title);
  // The same file again changes nothing, and a file that is not the sheet is turned away kindly.
  await loader.locator('input[type="file"]').setInputFiles({ name: "weekly.csv", mimeType: "text/csv", buffer: Buffer.from(SAMPLE_WEEKLY_NOTES, "utf8") });
  await loader.getByRole("button", { name: "Load the file" }).click();
  await expect(loader.locator("[role=status]")).toContainText("This file is already loaded. Nothing changed.");
  await loader.locator('input[type="file"]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("just some words\nand more words") });
  await loader.getByRole("button", { name: "Load the file" }).click();
  await expect(loader.locator("[role=alert]")).toContainText("Nothing could be read from that file.");

  // A woman sees the swapped week on Welcome and its question at the Table.
  await page.context().clearCookies();
  await signIn(page, JENNA);
  await expect(page.locator(".week-card").getByRole("heading", { name: before.title })).toBeVisible();
  await page.goto("/lounge/table");
  await expect(page.locator(".question-card--top")).toContainText(before.question);

  // She has no way into Leah's page of weeks.
  await page.goto("/lounge/desk/weeks");
  await expect(page).not.toHaveURL(/\/desk\/weeks/);
});
