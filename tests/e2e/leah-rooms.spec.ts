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
  await db`delete from room_items where member_id in (select id from members where lower(email) in (${JENNA}, ${MARIA}))`;
  await db`delete from blueprints where member_id in (select id from members where lower(email) = ${LEAH})`;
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
  // Two files in one go: a PDF and a Word document.
  await add.locator("input[type=file]").setInputFiles([
    { name: "Friday plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% a tiny test file\n") },
    { name: "Numbers worksheet.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("PK a tiny test file") },
  ]);
  await expect(add.locator(".room-file-list li", { hasText: "Friday plan.pdf" }).getByRole("button", { name: "Remove" })).toBeVisible();
  await expect(add.locator(".room-file-list li", { hasText: "Numbers worksheet.docx" }).getByRole("button", { name: "Remove" })).toBeVisible();
  await add.getByLabel("Something for her to work on").check();
  await expect(add.getByLabel(/Email Jenna that it's there/)).toBeChecked();
  await add.getByRole("button", { name: "Add", exact: true }).click();
  const task = page.locator(".room-item", { hasText: "Your first 90 days" });
  await expect(task).toBeVisible();
  await expect(task.locator(".room-attach", { hasText: "Friday plan" })).toBeVisible();
  await expect(task.locator(".room-attach", { hasText: "Numbers worksheet" })).toBeVisible();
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

test("Leah uploads a PDF once and shares it into several rooms; each woman gets her own copy", async ({ page, browser }) => {
  const [jenna] = await db<{ id: string }[]>`select id from members where lower(email) = ${JENNA}`;
  await signIn(page, LEAH);
  await page.goto("/lounge/rooms");
  await page.getByRole("button", { name: "Share with several women" }).click();
  const share = page.getByRole("form", { name: "Share with several women" });
  await share.getByLabel("Jenna Morales").check();
  await share.getByLabel("Maria Santos").check();
  await expect(share.getByText("2 chosen")).toBeVisible();
  await share.getByLabel("Title", { exact: true }).fill("January reading");
  await share.locator("input[type=file]").setInputFiles({ name: "January reading.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% shared test file\n") });
  await expect(share.locator(".room-file-list li", { hasText: "January reading.pdf" }).getByRole("button", { name: "Remove" })).toBeVisible();
  await share.getByLabel(/Something for them to work on/).check();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await share.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("form", { name: "Share with several women" })).toHaveCount(0);
  await expect
    .poll(async () => (await db`select 1 from room_items i join room_files f on f.item_id = i.id where i.title = 'January reading'`).length)
    .toBe(2);
  // Stored once, in the shared folder.
  const paths = await db<{ file_path: string }[]>`select distinct f.file_path from room_files f join room_items i on i.id = f.item_id where i.title = 'January reading'`;
  expect(paths).toHaveLength(1);
  expect(paths[0].file_path).toMatch(/^rooms\/shared\//);

  // Maria finds it in her room, to work on, and it opens.
  const maria = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(maria, MARIA);
  await maria.goto("/lounge/room");
  const hers = maria.locator(".room-item", { hasText: "January reading" });
  await expect(hers).toBeVisible();
  await expect(hers.getByText("To work on")).toBeVisible();
  const href = await hers.locator(".room-attach", { hasText: "January reading" }).getAttribute("href");
  expect((await maria.request.get(href!)).status()).toBe(200);

  // Taking it out of Jenna's room leaves Maria's copy, file and all.
  await page.goto(`/lounge/rooms/${jenna.id}`);
  const inJenna = page.locator(".room-item", { hasText: "January reading" });
  await inJenna.getByRole("button", { name: "Take out" }).click();
  await inJenna.getByRole("button", { name: "Yes, take it out" }).click();
  await expect(page.locator(".room-item", { hasText: "January reading" })).toHaveCount(0);
  await maria.reload();
  const again = await maria.locator(".room-item", { hasText: "January reading" }).locator(".room-attach").getAttribute("href");
  expect((await maria.request.get(again!)).status()).toBe(200);
  expect(copyProblems(await maria.locator("body").innerText())).toEqual([]);
});

test("Leah uploads her own Blueprint, it lands on her My Blueprint page, and the Becoming Scent is gone", async ({ page, browser }) => {
  const [leah] = await db<{ id: string }[]>`select id from members where lower(email) = ${LEAH}`;
  await signIn(page, LEAH);
  await page.goto("/lounge/desk");
  await expect(page.getByText("Becoming Scent")).toHaveCount(0);

  await page.locator("summary", { hasText: "Upload a Blueprint" }).click();
  const form = page.locator("details", { hasText: "Upload a Blueprint" }).locator("form");
  const who = form.getByLabel("Who is it for?");
  await expect(who.locator("option", { hasText: /^Me, Leah/ })).toHaveCount(1);
  await who.selectOption(leah.id);
  await form.locator("input[name=pdf]").setInputFiles({ name: "My Blueprint.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% a tiny test file\n") });
  await form.getByRole("button", { name: "Save her Blueprint" }).click();
  await expect(page.getByText("Saved. Yours is on your My Blueprint page.").first()).toBeVisible();
  // No "Blueprint ready" email to herself.
  expect(await db`select 1 from email_log where member_id = ${leah.id} and kind = 'blueprint_ready'`).toHaveLength(0);

  // Her own page has it, ready to open and download.
  await page.goto("/lounge/blueprint");
  const download = page.getByRole("link", { name: "Download" }).first();
  await expect(download).toBeVisible();
  expect((await page.request.get((await download.getAttribute("href"))!)).status()).toBe(200);
  await expect(page.getByText("Becoming Scent")).toHaveCount(0);

  // The women's lists stay the women's: Leah is not one of the twenty.
  await page.goto("/lounge/desk/women");
  await expect(page.locator(".pr-list").first()).toContainText("Jenna Morales");
  await expect(page.locator(".pr-list").first()).not.toContainText("Leah Roling");

  // And no woman is asked about a scent any more.
  const jenna = await browser.newPage();
  await signIn(jenna, JENNA);
  await jenna.goto("/lounge/blueprint");
  await expect(jenna.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(jenna.getByText(/scent/i)).toHaveCount(0);
  expect(copyProblems(await jenna.locator("body").innerText())).toEqual([]);
});

test("a hidden post shared without a name stays nameless for Leah's team on the Desk", async ({ page, browser }) => {
  const [jenna] = await db<{ id: string }[]>`select id from members where lower(email) = ${JENNA}`;
  const [post] = await db<{ id: string }[]>`
    insert into posts (member_id, room, body, anonymous, hidden) values (${jenna.id}, 'heart', 'A hard week I am not ready to put my name to.', true, true)
    returning id`;
  const [named] = await db<{ id: string }[]>`
    insert into posts (member_id, room, body, anonymous, hidden) values (${jenna.id}, 'wins', 'A hidden win with my name on it.', false, true)
    returning id`;
  await db`insert into replies (post_id, member_id, body, hidden) values (${post.id}, ${jenna.id}, 'Thank you all, from the one who wrote this.', true)`;
  const [sam0] = await db<{ team: boolean }[]>`select team from members where lower(email) = ${SAM}`;
  await db`update members set team = true where lower(email) = ${SAM}`;
  try {
    // Leah sees who wrote it, so she can care for her.
    await signIn(page, LEAH);
    await page.goto("/lounge/desk");
    const mod = page.getByRole("region", { name: "Moderation" });
    await expect(mod.getByRole("listitem").filter({ hasText: "A hard week" })).toContainText("Post from Jenna");

    // Her team sees the words and never the name, on the post or on her own reply beneath it.
    const sam = await browser.newPage();
    await signIn(sam, SAM);
    await sam.goto("/lounge/desk");
    const theirs = sam.getByRole("region", { name: "Moderation" });
    const hard = theirs.getByRole("listitem").filter({ hasText: "A hard week" });
    await expect(hard).toContainText("Post, shared without a name");
    await expect(hard).not.toContainText("Jenna");
    const thanks = theirs.getByRole("listitem").filter({ hasText: "Thank you all" });
    await expect(thanks).toContainText("Reply, shared without a name");
    await expect(thanks).not.toContainText("Jenna");
    // A post she put her name to still shows it.
    await expect(theirs.getByRole("listitem").filter({ hasText: "A hidden win" })).toContainText("Post from Jenna");
    expect(copyProblems(await theirs.innerText())).toEqual([]);
    await sam.close();
  } finally {
    await db`delete from posts where id in (${post.id}, ${named.id})`;
    await db`update members set team = ${sam0.team} where lower(email) = ${SAM}`;
  }
});
