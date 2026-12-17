import { expect, test } from "@playwright/test";
import { copyProblems, db, signIn } from "./helpers";

// Runs before lounge.spec.ts, which closes the shared database connection when it finishes.

const LEAH = "leah@example.com";
const JENNA = "jenna.morales@example.com";
const MARIA = "maria.santos@example.com";
const SAM = "sam.team@example.org"; // made one of Leah's team for the last check

test.afterAll(async () => {
  // Leave the sample women as the other tests expect them.
  await db`update members set team = false where lower(email) = ${SAM}`;
  await db`delete from room_items where member_id in (select id from members where lower(email) = ${JENNA})`;
});

test("each woman has her own room: Leah fills it, she works in it, and nobody else can see it", async ({ page, browser }) => {
  const [jenna] = await db<{ id: string }[]>`select id from members where lower(email) = ${JENNA}`;
  const [leah] = await db<{ id: string }[]>`select id from members where lower(email) = ${LEAH}`;

  // Leah sees a room for every woman, and opens Jenna's.
  await signIn(page, LEAH);
  await page.goto("/lounge/rooms");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("A room for each of them.");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.locator(".line-row", { hasText: "Jenna Morales" }).click();
  await expect(page).toHaveURL(new RegExp(`/lounge/rooms/${jenna.id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jenna’s Room");
  await expect(page.getByText("Des Moines, IA").first()).toBeVisible();
  await expect(page.getByText("Jenna's room is ready for you.")).toBeVisible();

  // Something to work on, with a note, a video and a worksheet.
  await page.getByRole("button", { name: "Add to Jenna's room" }).click();
  let add = page.getByRole("form", { name: "Add to Jenna's room" });
  await add.getByLabel("Title", { exact: true }).fill("Your first 90 days");
  await add.getByLabel("Your note").fill("Start with the three numbers you watch every Monday.\n\nBring them on Friday.");
  await add.getByLabel("A link").fill("https://youtu.be/dQw4w9WgXcQ");
  await add.locator("input[type=file]").setInputFiles({ name: "Friday plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% a tiny test file\n") });
  await expect(add.getByText("Friday plan.pdf")).toBeVisible();
  await add.getByLabel("Something for her to work on").check();
  await expect(add.getByLabel(/Email Jenna that it's there/)).toBeChecked();
  await add.getByRole("button", { name: "Add", exact: true }).click();
  const task = page.locator(".room-item", { hasText: "Your first 90 days" });
  await expect(task).toBeVisible();
  await expect(task.locator(".room-attach", { hasText: "Friday plan" })).toBeVisible();
  await expect(task.locator("iframe")).toHaveCount(1);

  // A second thing right after: still only one email, so a busy afternoon doesn't fill her inbox.
  await page.getByRole("button", { name: "Add to Jenna's room" }).click();
  add = page.getByRole("form", { name: "Add to Jenna's room" });
  await add.getByLabel("Title", { exact: true }).fill("A question to sit with");
  await add.getByLabel("Your note").fill("What would you stop doing if no one would notice?");
  await add.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".room-item", { hasText: "A question to sit with" })).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await expect.poll(async () => (await db`select 1 from email_log where kind = 'room' and member_id = ${jenna.id}`).length).toBe(1);

  // Jenna sees it on Welcome and in her menu, and opens her room.
  const her = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(her, JENNA);
  await expect(her.getByText("One thing from Leah to work on.")).toBeVisible();
  await expect(her.locator(".room-welcome")).toContainText("Your first 90 days");
  expect(copyProblems(await her.locator("body").innerText())).toEqual([]);
  await her.getByRole("link", { name: "Open my room" }).click();
  await expect(her).toHaveURL(/\/lounge\/room$/);
  await expect(her.getByRole("heading", { level: 1 })).toHaveText("Jenna’s Room");
  await expect(her.getByText("1 thing to work on")).toBeVisible();
  const mine = her.locator(".room-item", { hasText: "Your first 90 days" });
  await expect(mine.getByText("New", { exact: true })).toBeVisible();
  await expect(mine.getByText("Bring them on Friday.")).toBeVisible();
  // The worksheet opens for her.
  const href = await mine.locator(".room-attach", { hasText: "Friday plan" }).getAttribute("href");
  expect((await her.request.get(href!)).status()).toBe(200);
  // Leah's things stay as Leah left them: no Change or Take out for Jenna.
  await expect(mine.getByRole("button", { name: "Take out" })).toHaveCount(0);
  await expect(mine.getByRole("button", { name: "Change" })).toHaveCount(0);
  expect(copyProblems(await her.locator("body").innerText())).toEqual([]);

  // She answers, ticks it done, and adds her own work.
  await mine.getByRole("button", { name: "Answer" }).click();
  await mine.getByPlaceholder("Write to Leah…").fill("I picked collections, new patients and case acceptance.");
  await mine.getByRole("button", { name: "Send" }).click();
  await expect(mine.getByText("I picked collections, new patients and case acceptance.")).toBeVisible();
  await mine.getByLabel("Your first 90 days: done").check();
  await expect.poll(async () => (await db`select done_at from room_items where title = 'Your first 90 days'`)[0].done_at).not.toBeNull();
  await her.getByRole("button", { name: "Add to your room" }).click();
  const own = her.getByRole("form", { name: "Add to your room" });
  await own.getByLabel("Title", { exact: true }).fill("My numbers, week one");
  await own.getByLabel("Your words").fill("Collections 41k. New patients 22.");
  await own.getByRole("button", { name: "Add", exact: true }).click();
  await expect(her.locator(".room-item", { hasText: "My numbers, week one" })).toBeVisible();
  await her.reload();
  await expect(her.getByText("Nothing waiting on you right now")).toBeVisible();
  expect(copyProblems(await her.locator("body").innerText())).toEqual([]);
  // One email to Leah for the answer and the addition together.
  await expect.poll(async () => (await db`select 1 from email_log where kind = 'room' and member_id = ${leah.id}`).length).toBe(1);

  // Leah sees what's new, and Jenna's work.
  await page.goto("/lounge/rooms");
  const row = page.locator(".line-row", { hasText: "Jenna Morales" });
  await expect(row).toContainText("2 new");
  await expect(row).toContainText("1 of 1 done");
  await row.click();
  await expect(page.locator(".room-item", { hasText: "My numbers, week one" })).toContainText("Collections 41k.");
  const done = page.locator(".room-item", { hasText: "Your first 90 days" });
  await expect(done).toContainText("I picked collections, new patients and case acceptance.");
  await expect(done.getByText(/^Done /)).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);

  // Maria has a room of her own, and Jenna's stays closed to her.
  const maria = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(maria, MARIA);
  await maria.goto("/lounge/room");
  await expect(maria.getByRole("heading", { level: 1 })).toHaveText("Maria’s Room");
  await expect(maria.getByText("Your room is ready.")).toBeVisible();
  await expect(maria.getByText("Your first 90 days")).toHaveCount(0);
  await maria.goto(`/lounge/rooms/${jenna.id}`);
  await expect(maria).toHaveURL(/\/lounge$/);
  await maria.goto("/lounge/rooms");
  await expect(maria).toHaveURL(/\/lounge$/);
  await expect(maria.getByText("My numbers, week one")).toHaveCount(0);

  // Leah's team helps run the Lounge, but the rooms are Leah's alone.
  await db`update members set team = true where lower(email) = ${SAM}`;
  const sam = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await signIn(sam, SAM);
  await expect(sam.locator("nav.side-nav").getByRole("link", { name: "Rooms" })).toHaveCount(0);
  await sam.goto(`/lounge/rooms/${jenna.id}`);
  await expect(sam).toHaveURL(/\/lounge\/desk$/);
  await sam.goto("/lounge/room");
  await expect(sam).toHaveURL(/\/lounge\/desk$/);

  // Jenna can take out what she added.
  await her.locator(".room-item", { hasText: "My numbers, week one" }).getByRole("button", { name: "Take out" }).click();
  await her.locator(".room-item", { hasText: "My numbers, week one" }).getByRole("button", { name: "Yes, take it out" }).click();
  await expect(her.locator(".room-item", { hasText: "My numbers, week one" })).toHaveCount(0);
});
