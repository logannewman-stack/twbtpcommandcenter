import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { APART_SETTING, checkPeople, peopleRows } from "../../src/lib/setup/people-check";
import { importMemberList, MEMBER_LIST_SETTING } from "../../src/lib/setup/people-import";
import { suggestKeep, tidyDoubles } from "../../src/lib/setup/people-merge";
import { copyProblems, db, signIn } from "./helpers";

// One woman entered twice: the member list brought her in under one email, and she was then invited
// under another. Every name and address here is made up.
const LEAH = "leah@example.com";
const OLD = "mara.quill@example.com"; // from the list: her scores and Blueprint, never invited
const NEW = "mara@quillpractice.example.org"; // invited today, nothing else yet
const TESS_IN = "tess.arden@example.com"; // has come in
const TESS_NEW = "tessa@ardendental.example.org"; // invited under a second email, a nickname apart
const ALL = [OLD, NEW, TESS_IN, TESS_NEW, "jenna.other@example.org"];

async function clean() {
  await db`delete from email_log where to_email = any(${ALL})`;
  await db`delete from members where lower(email) = any(${ALL})`;
  await db`delete from settings where key = ${APART_SETTING}`;
}
test.beforeEach(clean);
test.afterAll(clean);

async function add(first: string, last: string, email: string, more: { level?: string; daysAgo?: number; coaching?: boolean } = {}) {
  const [m] = await db<{ id: string }[]>`
    insert into members (first_name, last_name, email, level, role, coaching, created_at)
    values (${first}, ${last}, ${email}, ${more.level ?? "becoming"}, 'member', ${more.coaching ?? false}, now() - make_interval(days => ${more.daysAgo ?? 0}))
    returning id`;
  await db`insert into notification_settings (member_id) values (${m.id}) on conflict do nothing`;
  return m.id;
}

/** As if her invitation went out and reached her inbox, with a link she can still use. */
async function invite(id: string, email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db`insert into login_tokens (token_hash, member_id, purpose, expires_at)
           values (${createHash("sha256").update(token).digest("hex")}, ${id}, 'invitation', now() + interval '14 days')`;
  await db`insert into email_log (member_id, kind, to_email, subject, provider_id, delivery) values (${id}, 'invitation', ${email}, 'Welcome', ${`id-${id}`}, 'delivered')`;
  await db`update members set invited_at = now() where id = ${id}`;
  return `/lounge/auth/welcome?token=${encodeURIComponent(token)}`;
}

/** The record the member list made: scores, a Blueprint, a course, something in her room, a note. */
async function fill(id: string, email: string) {
  await db`insert into assessments (member_id, email, source, energy, emotional, decision, leadership, relationship) values (${id}, ${email}, 'leah', 13, 14, 14, 16, 22)`;
  await db`insert into blueprints (member_id, true_north, word, pdf_path, uploaded_at) values (${id}, 'energy', 'Steady', 'blueprints/test/mara.pdf', now())`;
  await db`insert into profiles (member_id, city) values (${id}, 'Ames')`;
  await db`insert into one_things (member_id, month, choice) values (${id}, 1, 'joy')`;
  const [course] = await db<{ id: string }[]>`select id from courses order by created_at limit 1`;
  await db`insert into course_grants (course_id, member_id) values (${course.id}, ${id})`;
  await db`insert into room_items (member_id, title, body) values (${id}, 'Your welcome note', 'So glad you are here.')`;
  return course.id;
}

test("the record she was invited at stays, and her scores and Blueprint come over to it", async ({ page }) => {
  const oldId = await add("Mara", "Quill", OLD, { level: "legacy", daysAgo: 4, coaching: true });
  const newId = await add("Mara", "Quill", NEW);
  const courseId = await fill(oldId, OLD);
  await db`insert into course_grants (course_id, member_id) values (${courseId}, ${newId})`; // the same course on both
  const link = await invite(newId, NEW);

  const rows = (await peopleRows(db)).filter((r) => r.status !== "paused");
  const check = checkPeople(rows);
  const mine = check.doubles.filter((d) => d.ids.includes(oldId));
  expect(mine).toEqual([{ kind: "same_name", ids: expect.arrayContaining([oldId, newId]) }]);
  expect(suggestKeep(mine[0].ids.map((id) => rows.find((r) => r.id === id)!))).toEqual({ keepId: newId, sure: true });

  // More pairs than expected: nothing is touched.
  expect(await tidyDoubles(db, rows, mine, 0)).toMatchObject({ merged: 0, refused: true });
  expect((await db`select 1 from members where id = ${oldId}`).length).toBe(1);

  const out = await tidyDoubles(db, rows, mine, 2);
  expect(out).toMatchObject({ merged: 1, left: 0, refused: false });
  expect(out.notes.join(" ")).not.toMatch(/mara|quill|example/i);
  expect(out.notes[0]).toContain("keeping the record that was invited");
  expect(out.notes[0]).toContain("she is at legacy now (the other record said becoming)");

  // One record is left, at the email her invitation went to.
  const left = await db<{ id: string; email: string; level: string; coaching: boolean; created_at: Date }[]>`
    select id, email, level, coaching, created_at from members where lower(email) = any(${[OLD, NEW]})`;
  expect(left).toHaveLength(1);
  expect(left[0]).toMatchObject({ id: newId, email: NEW, level: "legacy", coaching: true });
  expect(Date.now() - left[0].created_at.getTime()).toBeGreaterThan(3 * 86_400_000);

  // Everything she had came over, once.
  const [scores] = await db<{ n: number; energy: number }[]>`select count(*)::int as n, max(energy) as energy from assessments where member_id = ${newId}`;
  expect(scores).toEqual({ n: 1, energy: 13 });
  const [bp] = await db<{ true_north: string; word: string; pdf_path: string }[]>`select true_north, word, pdf_path from blueprints where member_id = ${newId}`;
  expect(bp).toEqual({ true_north: "energy", word: "Steady", pdf_path: "blueprints/test/mara.pdf" });
  expect((await db`select 1 from profiles where member_id = ${newId} and city = 'Ames'`).length).toBe(1);
  expect((await db`select 1 from one_things where member_id = ${newId} and month = 1`).length).toBe(1);
  expect((await db`select 1 from course_grants where member_id = ${newId}`).length).toBe(1);
  expect((await db`select 1 from room_items where member_id = ${newId} and title = 'Your welcome note'`).length).toBe(1);

  // The record that went is written down, as it stood.
  const [kept] = await db<{ email: string; word: string }[]>`
    select removed->>'email' as email, removed->'blueprint'->>'word' as word from merged_people where kept_id = ${newId}`;
  expect(kept).toEqual({ email: OLD, word: "Steady" });

  // Her invitation link still opens, with her name and the email it was sent to.
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Welcome, Mara." })).toBeVisible();
  await expect(page.getByLabel("Your username")).toHaveValue(NEW);

  // Nobody is in twice any more.
  expect(checkPeople(await peopleRows(db)).doubles.filter((d) => d.ids.includes(newId))).toEqual([]);

  // A later version of the member list still has her old email. She is not brought in again:
  // the list's details go to the record that stayed. Someone with her name under a third email
  // is left out and counted.
  const [{ value: original }] = await db<{ value: Record<string, unknown> }[]>`select value from settings where key = ${MEMBER_LIST_SETTING}`;
  const list = [
    ["Name", "Status", "Level", "Email", "Capacity Assessment", "Energy", "Emotional", "Decision", "Leadership", "Relationship", "True north", "Word for 2027"],
    ["Mara Quill", "In", "The Leadership Legacy ($10000)", OLD, "Taken Dec 5", "13", "14", "14", "16", "22", "Energy", "Steady"],
    ["Mara Quill", "In", "The Leadership Legacy ($10000)", "jenna.other@example.org", "Not yet"],
  ]
    .map((r) => r.join("\t"))
    .join("\n");
  try {
    expect(await importMemberList(db, list)).toMatchObject({ added: 0, already: 1, twins: 1 });
    const after = await db<{ email: string }[]>`select email from members where lower(email) = any(${ALL})`;
    expect(after).toEqual([{ email: NEW }]);
    expect((await db`select 1 from assessments where member_id = ${newId}`).length).toBe(1);
  } finally {
    await db`update settings set value = ${db.json(original as never)} where key = ${MEMBER_LIST_SETTING}`;
  }
});

test("the record she has come in with stays, even when the names are a nickname apart", async () => {
  const inId = await add("Tess", "Arden", TESS_IN, { level: "becoming", daysAgo: 4 });
  await db`insert into member_passwords (member_id, hash) values (${inId}, 'not-a-real-hash')`;
  await db`update members set status = 'active' where id = ${inId}`;
  await db`insert into assessments (member_id, email, source, energy, emotional, decision, leadership, relationship) values (${inId}, ${TESS_IN}, 'leah', 20, 21, 21, 24, 21)`;
  const newId = await add("Tessa", "Arden", TESS_NEW);
  await invite(newId, TESS_NEW);
  // The same scores typed in on both would otherwise show as two sittings.
  await db`insert into assessments (member_id, email, source, energy, emotional, decision, leadership, relationship) values (${newId}, ${TESS_NEW}, 'leah', 20, 21, 21, 24, 21)`;

  const rows = (await peopleRows(db)).filter((r) => r.status !== "paused");
  const mine = checkPeople(rows).doubles.filter((d) => d.ids.includes(inId));
  expect(mine).toEqual([{ kind: "close_name", ids: expect.arrayContaining([inId, newId]) }]);

  const out = await tidyDoubles(db, rows, mine, 2);
  expect(out).toMatchObject({ merged: 1, refused: false });
  expect(out.notes[0]).toContain("keeping the record that has come in");

  const left = await db<{ id: string; status: string }[]>`select id, status from members where lower(email) = any(${[TESS_IN, TESS_NEW]})`;
  expect(left).toEqual([{ id: inId, status: "active" }]);
  expect((await db`select 1 from member_passwords where member_id = ${inId}`).length).toBe(1);
  expect((await db`select 1 from assessments where member_id = ${inId}`).length).toBe(1);
  // What was emailed to her other address stays on record, no longer tied to anyone.
  const [mail] = await db<{ member_id: string | null }[]>`select member_id from email_log where to_email = ${TESS_NEW}`;
  expect(mail.member_id).toBeNull();
});

test("Leah sees a woman who is in twice, keeps one, and is stopped from adding a third", async ({ page }) => {
  const oldId = await add("Mara", "Quill", OLD, { level: "legacy", daysAgo: 4 });
  const newId = await add("Mara", "Quill", NEW);
  await fill(oldId, OLD);
  await invite(newId, NEW);

  await signIn(page, LEAH);
  await page.goto("/lounge/desk/people");
  const card = page.locator(".look-card");
  await expect(card).toContainText("Worth a look");
  await expect(card).toContainText("Mara Quill looks to be in twice, under two emails.");
  await expect(card).toContainText("Holds her scores, her Blueprint, 1 course and things in her room");
  expect(copyProblems(await card.innerText())).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  // In the list, her delivered invitation says so.
  await expect(page.locator(".people-row", { hasText: NEW })).toContainText("· delivered · hasn't come in yet");

  // The suggested one is the record her invitation went to.
  const invited = card.locator(".double-row", { hasText: NEW });
  page.once("dialog", (d) => {
    expect(d.message()).toContain(`She signs in with ${NEW}.`);
    void d.accept();
  });
  await invited.getByRole("button", { name: "Keep this one (suggested)" }).click();
  await expect(page.locator(".look-card", { hasText: "Mara Quill" })).toHaveCount(0);
  await expect(page.locator(".people-row", { hasText: OLD })).toHaveCount(0);
  await expect(page.locator(".people-row", { hasText: NEW })).toHaveCount(1);
  expect((await db`select 1 from members where id = ${oldId}`).length).toBe(0);
  expect((await db`select 1 from assessments where member_id = ${newId}`).length).toBe(1);
  const [by] = await db<{ merged_by: string | null }[]>`select merged_by from merged_people where kept_id = ${newId}`;
  expect(by.merged_by).not.toBeNull();

  // Adding her again under a third email is caught before it happens.
  await page.getByLabel("Who? One person per line").fill("Mara Quill, jenna.other@example.org");
  await page.locator("label.kind-option", { hasText: "The Owners’ Lounge" }).click();
  await page.getByRole("button", { name: "Add them" }).click();
  const warn = page.locator("form .notice[role=alert]", { hasText: "looks like someone already here" });
  await expect(warn).toContainText(`Mara Quill looks like someone already here: Mara Quill (${NEW}).`);
  expect((await db`select 1 from members where lower(email) = 'jenna.other@example.org'`).length).toBe(0);
  await expect(page.getByLabel("Who? One person per line")).toHaveValue("Mara Quill, jenna.other@example.org");

  // She really is someone else: Leah says so, and she is added.
  await warn.getByLabel("Add anyway: they are different people").check();
  await page.getByRole("button", { name: "Add them" }).click();
  await expect(page.locator("form [role=status]")).toContainText("Mara is added");
  expect((await db`select 1 from members where lower(email) = 'jenna.other@example.org'`).length).toBe(1);

  // Now two women share a name. Leah says they are two different women, and the Lounge stops asking.
  await page.reload();
  const again = page.locator(".look-card", { hasText: "Mara Quill looks to be in twice" });
  await expect(again).toBeVisible();
  await again.getByRole("button", { name: "They're two different women" }).click();
  await expect(page.locator(".look-card", { hasText: "Mara Quill looks to be in twice" })).toHaveCount(0);
  const status = await (await page.request.get("/lounge/api/status")).text();
  expect(status).toContain("Anyone in twice: Nobody is in twice.");
});

test("an invitation that came back is at the top of the page, by name", async ({ page }) => {
  const id = await add("Mara", "Quill", OLD);
  await db`insert into email_log (member_id, kind, to_email, subject, provider_id, delivery) values (${id}, 'invitation', ${OLD}, 'Welcome', 'id-back', 'bounced')`;
  await db`update members set invited_at = now() where id = ${id}`;
  await signIn(page, LEAH);
  await page.goto("/lounge/desk/people");
  await expect(page.locator(".look-card")).toContainText(`Mara Quill hasn't received her invitation: the email to ${OLD} came back.`);
  await expect(page.locator(".people-row", { hasText: OLD }).locator(".tag--warn")).toHaveText("Invitation came back · check her email");
  const status = await (await page.request.get("/lounge/api/status")).text();
  expect(status).toContain("1 invitation did not reach an inbox (1 bounced or refused, 0 never left).");
  expect(status).not.toContain("Quill");
});
