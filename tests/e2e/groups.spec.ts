import { expect, test } from "@playwright/test";
import { copyProblems, db, signIn, signInLink } from "./helpers";

const LEAH = "leah@example.com";
const RACHEL = "rachel.kim@example.com"; // The Becoming Year: no private line of her own
const MARIA = "maria.santos@example.com";
const KELLY = "kelly.hart@example.com"; // a sample course client, coached one on one, in the Spring Mastermind
const NORA = "nora.blake@example.org";
const GROUP = "Thursday Circle";

test.afterAll(async () => {
  // Leave the sample women as the other tests expect them.
  await db`update members set coaching = false where lower(email) = ${RACHEL}`;
  await db`delete from coaching_group_members where member_id in (select id from members where lower(email) = ${RACHEL})`;
  // The connection is shared with the files that run after this one; lounge.spec.ts closes it.
});

test("Leah starts a group and coaches one on one; what's written in a group stays in it", async ({ page, browser }) => {
  await signIn(page, LEAH);
  await page.goto("/lounge/desk/people");

  // A new group.
  await page.getByText("Start a group").click();
  const start = page.locator("form", { has: page.getByRole("button", { name: "Start the group" }) });
  await start.getByLabel("Name").fill(GROUP);
  await start.getByLabel("A line about it (optional)").fill("Eight weeks on leading without carrying it all.");
  await start.getByRole("button", { name: "Start the group" }).click();
  await expect(page.locator(".group-row", { hasText: GROUP })).toBeVisible();
  const [group] = await db<{ id: string }[]>`select id from coaching_groups where name = ${GROUP}`;
  expect(group).toBeTruthy();

  // Rachel gets coaching and joins the group, from her row.
  const row = page.locator(".people-row", { hasText: RACHEL });
  await row.getByText("Coaching and groups").click();
  await row.getByLabel(/One on one coaching/).check();
  await row.getByLabel(GROUP).check();
  await row.getByRole("button", { name: "Save" }).click();
  await expect
    .poll(async () => (await db`select coaching from members where lower(email) = ${RACHEL}`)[0].coaching)
    .toBe(true);
  await expect.poll(async () => (await db`select 1 from coaching_group_members where group_id = ${group.id}`).length).toBe(1);

  // A coaching client who isn't in the Lounge, invited straight into the group with no course.
  await page.reload();
  await page.getByLabel("Who? One person per line").fill(`Nora Blake, ${NORA}`);
  await page.getByText("Courses, coaching or a group").click();
  await page.getByLabel("One on one coaching: a private line with you").check();
  await page.getByLabel("Add them to a group").selectOption({ label: GROUP });
  await page.getByRole("button", { name: "Add them" }).click();
  await expect(page.locator("form [role=status]").first()).toContainText("Nora is added");
  await expect(page.locator("form [role=status]").first()).toContainText(`in ${GROUP}`);
  const [nora] = await db<{ id: string; role: string; coaching: boolean }[]>`select id, role, coaching from members where lower(email) = ${NORA}`;
  expect(nora).toMatchObject({ role: "client", coaching: true });
  expect((await db`select 1 from coaching_group_members where group_id = ${group.id} and member_id = ${nora.id}`).length).toBe(1);
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);

  // Rachel writes on the group's table, and has a line to Leah now.
  const rachel = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(rachel, RACHEL);
  await rachel.goto(`/lounge/groups/${group.id}`);
  await expect(rachel.getByRole("heading", { level: 1 })).toHaveText(GROUP);
  await expect(rachel.getByText("Eight weeks on leading without carrying it all.")).toBeVisible();
  await rachel.getByPlaceholder("A question, a win, something you're working through.").fill("Our first post: what are you each putting down this week?");
  await rachel.getByRole("button", { name: "Share with the group" }).click();
  await expect(rachel.getByText("Our first post: what are you each putting down this week?")).toBeVisible();
  expect(copyProblems(await rachel.locator("body").innerText())).toEqual([]);
  await rachel.goto("/lounge/private");
  await expect(rachel.getByText("Part of your coaching with Leah.")).toBeVisible();

  // Maria isn't in the group: it doesn't open for her, and nothing from it reaches the Lounge.
  const maria = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(maria, MARIA);
  const res = await maria.goto(`/lounge/groups/${group.id}`);
  expect(res?.status()).toBe(404);
  await maria.goto("/lounge/table");
  await expect(maria.getByText("Our first post")).toHaveCount(0);
  await maria.goto("/lounge");
  await expect(maria.getByText("Our first post")).toHaveCount(0);
  await maria.goto("/lounge/private");
  await expect(maria).toHaveURL(/\/lounge$/);

  // Kelly, a course client coached one on one, finds her line and her own group on her home, and
  // can't open a group she isn't in.
  const kelly = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await kelly.goto(await signInLink(KELLY));
  await kelly.waitForURL(/\/lounge\/courses$/);
  await expect(kelly.getByRole("link", { name: /My line to Leah/ }).first()).toBeVisible();
  await expect(kelly.getByRole("link", { name: /Spring Mastermind/ }).first()).toBeVisible();
  expect(copyProblems(await kelly.locator("body").innerText())).toEqual([]);
  await kelly.getByRole("link", { name: /Spring Mastermind/ }).first().click();
  await expect(kelly.getByRole("heading", { level: 1 })).toHaveText("Spring Mastermind");
  await expect(kelly.getByText("finally interviewing associates next week", { exact: false })).toBeVisible();
  expect((await kelly.goto(`/lounge/groups/${group.id}`))?.status()).toBe(404);
  await kelly.goto("/lounge/private");
  await expect(kelly.getByText("Part of your coaching with Leah.")).toBeVisible();
  await kelly.getByLabel("Your note to Leah").fill("See you Thursday.");
  await kelly.getByRole("button", { name: "Send", exact: true }).click();
  await expect(kelly.getByText("See you Thursday.")).toBeVisible();

  // Leah sees Kelly's line among hers, marked as coaching.
  await page.goto("/lounge/private");
  const line = page.locator(".line-row", { hasText: "Kelly" });
  await expect(line).toContainText("Coaching");
  await expect(line).toContainText("See you Thursday.");

  // Closing the group takes it away from its people; Leah still sees it.
  await page.goto("/lounge/desk/people");
  const g = page.locator(".group-row", { hasText: GROUP });
  await g.getByText(`Rename or close ${GROUP}`).click();
  await g.getByLabel(/Closed/).check();
  await g.getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => (await db`select archived from coaching_groups where id = ${group.id}`)[0].archived).toBe(true);
  expect((await rachel.goto(`/lounge/groups/${group.id}`))?.status()).toBe(404);
  await page.goto(`/lounge/groups/${group.id}`);
  await expect(page.getByText("This group is closed.")).toBeVisible();
});
