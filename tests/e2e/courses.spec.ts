import { createHash, randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { copyProblems, db, signIn } from "./helpers";

const LEAH = "leah@example.com";
const JENNA = "jenna.morales@example.com"; // The Leadership Legacy
const MARIA = "maria.santos@example.com"; // The Becoming Year

// The shared test database connection is closed by lounge.spec.ts, which runs after this file.

/** The link in an invitation email, made the way the Lounge makes it. */
async function invitationLink(email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const [m] = await db<{ id: string }[]>`select id from members where lower(email) = ${email.toLowerCase()}`;
  await db`insert into login_tokens (token_hash, member_id, purpose, expires_at)
           values (${createHash("sha256").update(token).digest("hex")}, ${m.id}, 'invitation', now() + interval '14 days')`;
  return `/lounge/auth/welcome?token=${encodeURIComponent(token)}`;
}

async function noSideScroll(page: Page, what: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${what} scrolls sideways`).toBeLessThanOrEqual(1);
}

test("Leah invites a course client, who chooses a password and signs in with it", async ({ page, browser }) => {
  const EMAIL = "rosa.vega@example.com";
  await signIn(page, LEAH);
  await page.goto("/lounge/desk/people");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await noSideScroll(page, "People and invitations");
  await page.getByLabel("Who? One person per line").fill(`Rosa Vega, ${EMAIL}\nno email on this line`);
  await page.getByLabel("Calm Mornings, Steady Days").check();
  await page.getByRole("button", { name: "Add them" }).click();
  await expect(page.locator("form [role=status]")).toContainText("Rosa is added");
  await expect(page.locator("form [role=alert]")).toContainText("no email");
  await expect(page.getByLabel("Who? One person per line")).toHaveValue("no email on this line");
  // This site has no email set up (like the live site before Resend), and says so plainly.
  await expect(page.locator("form [role=status]")).toContainText("Email isn't set up yet");
  await expect(page.getByText("Email isn't connected yet")).toBeVisible();

  const [rosa] = await db<{ id: string; role: string; invited_at: Date | null }[]>`select id, role, invited_at from members where email = ${EMAIL}`;
  expect(rosa.role).toBe("client");
  expect(rosa.invited_at).toBeNull();
  const grant = await db`select 1 from course_grants g join courses c on c.id = g.course_id where g.member_id = ${rosa.id} and c.title = 'Calm Mornings, Steady Days'`;
  expect(grant.length).toBe(1);

  // So Leah copies a join link to send herself; nothing is emailed.
  const row = page.locator(".people-row", { hasText: EMAIL });
  await expect(row).toContainText("Not invited yet");
  await row.getByRole("button", { name: "Copy join link" }).click();
  await expect(row.getByRole("textbox", { name: "Rosa's join link" })).toHaveValue(/\/lounge\/auth\/welcome\?token=/);
  const [after] = await db<{ invited_at: Date | null }[]>`select invited_at from members where id = ${rosa.id}`;
  expect(after.invited_at).not.toBeNull();

  // Her invitation opens the page where she chooses a password, with her username shown.
  const rosaPage = await browser.newPage();
  const link = await invitationLink(EMAIL);
  await rosaPage.goto(link);
  await expect(rosaPage.getByRole("heading", { name: "Welcome, Rosa." })).toBeVisible();
  await expect(rosaPage.getByLabel("Your username")).toHaveValue(EMAIL);
  // On a phone her email is shown whole, not cut off by its box.
  await rosaPage.setViewportSize({ width: 390, height: 844 });
  expect(await rosaPage.getByLabel("Your username").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(copyProblems(await rosaPage.locator("body").innerText())).toEqual([]);
  await rosaPage.getByLabel("Choose a password").fill("password123");
  await rosaPage.getByLabel("Type it once more").fill("password123");
  await rosaPage.getByRole("button", { name: "Save and come in" }).click();
  await expect(rosaPage.locator("form [role=alert]")).toBeVisible();
  await rosaPage.getByLabel("Choose a password").fill("a quiet walk before clinic");
  await rosaPage.getByLabel("Type it once more").fill("a quiet walk before clinic");
  await rosaPage.getByRole("button", { name: "Save and come in" }).click();
  await rosaPage.waitForURL(/\/lounge\/courses$/);
  await expect(rosaPage.getByRole("heading", { name: "Welcome, Rosa." })).toBeVisible();
  await expect(rosaPage.getByText("Calm Mornings, Steady Days").first()).toBeVisible();
  const [pw] = await db<{ hash: string }[]>`select hash from member_passwords where member_id = ${rosa.id}`;
  expect(pw.hash).toMatch(/^scrypt\$/);
  expect(pw.hash).not.toContain("quiet walk");

  // A course client sees only her courses: Lounge rooms send her back.
  for (const room of ["/lounge", "/lounge/table", "/lounge/library", "/lounge/meet", "/lounge/desk"]) {
    await rosaPage.goto(room);
    await expect(rosaPage, room).toHaveURL(/\/lounge\/courses$/);
  }
  await expect(rosaPage.getByRole("link", { name: "The Table" })).toHaveCount(0);
  await rosaPage.close();

  // The invitation works once.
  const again = await browser.newPage();
  await again.goto(link);
  await expect(again.getByText("Let's get you a fresh link.")).toBeVisible();

  // Signing in: a wrong password is turned away, the right one opens her courses.
  await again.goto("/lounge/login");
  expect(copyProblems(await again.locator("body").innerText())).toEqual([]);
  await again.getByLabel("Username").fill(EMAIL);
  await again.getByLabel("Password", { exact: true }).fill("not my password at all");
  await again.getByRole("button", { name: "Sign in" }).click();
  await expect(again.locator("form [role=alert]")).toBeVisible();
  await again.getByLabel("Password", { exact: true }).fill("a quiet walk before clinic");
  await again.getByRole("button", { name: "Sign in" }).click();
  await again.waitForURL(/\/lounge\/courses$/);
  await again.goto("/lounge/account");
  await expect(again.getByText(EMAIL).first()).toBeVisible();
  expect(copyProblems(await again.locator("body").innerText())).toEqual([]);
  await again.close();
});

test("Leah builds a course, opens it to a level, and sees who finished", async ({ page, browser }) => {
  await signIn(page, LEAH);
  await page.goto("/lounge/desk/courses");
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await page.getByLabel("Title", { exact: true }).fill("A Gentler Friday");
  await page.getByRole("button", { name: "Create the course" }).click();
  await page.waitForURL(/\/lounge\/desk\/courses\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "A Gentler Friday" })).toBeVisible();

  // A lesson with a video link; a link that can't play is turned down kindly.
  const add = page.locator("form", { has: page.getByRole("button", { name: "Add the lesson" }) });
  await add.getByLabel("Lesson title").fill("Closing the week well");
  await add.getByLabel("Video link (optional)").fill("https://example.com/not-a-video");
  await add.getByRole("button", { name: "Add the lesson" }).click();
  await expect(add.locator("[role=alert]")).toContainText("YouTube, Vimeo, Loom or Wistia");
  await add.getByLabel("Video link (optional)").fill("https://youtu.be/dQw4w9WgXcQ");
  await add.getByLabel("What you'd like them to read (optional)").fill("Write down three things that went well.\n\nThen close the laptop.");
  await add.getByRole("button", { name: "Add the lesson" }).click();
  const lesson = page.locator("details.lesson-admin", { hasText: "Closing the week well" });
  await expect(lesson).toBeVisible();

  // A workbook goes straight to storage, then onto the lesson.
  await lesson.locator("summary").click();
  await lesson.locator("input[type=file][multiple]").setInputFiles({
    name: "Friday worksheet.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% a tiny test file\n"),
  });
  await expect(lesson.locator(".file-chip", { hasText: "Friday worksheet" })).toBeVisible();
  expect(copyProblems(await page.locator("body").innerText())).toEqual([]);
  await noSideScroll(page, "the course editor");

  // Open it to The Becoming Year and publish.
  await page.getByLabel("The Becoming Year").check();
  await page.getByRole("button", { name: "Save levels" }).click();
  await expect(page.getByText("Saved.").first()).toBeVisible();
  await page.getByRole("button", { name: "Publish the course" }).click();
  await expect(page.getByText("It's live")).toBeVisible();
  const [course] = await db<{ slug: string; status: string }[]>`select slug, status from courses where title = 'A Gentler Friday'`;
  expect(course.status).toBe("published");

  // Maria (The Becoming Year) has it; Jenna (The Leadership Legacy) doesn't.
  const maria = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signIn(maria, MARIA);
  await maria.goto("/lounge/courses");
  await maria.getByRole("link", { name: /A Gentler Friday/ }).click();
  await maria.getByRole("link", { name: "Begin the first lesson" }).click();
  await expect(maria.getByRole("heading", { name: "Closing the week well" })).toBeVisible();
  await expect(maria.locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  await expect(maria.getByRole("link", { name: /Friday worksheet/ })).toBeVisible();
  expect(copyProblems(await maria.locator("body").innerText())).toEqual([]);
  await noSideScroll(maria, "a lesson");
  await maria.getByRole("button", { name: "I've finished this lesson" }).click();
  await expect(maria.getByText("You finished this lesson")).toBeVisible();
  await maria.close();

  const jenna = await browser.newPage();
  await signIn(jenna, JENNA);
  const res = await jenna.goto(`/lounge/courses/${course.slug}`);
  expect(res?.status()).toBe(404);
  await jenna.close();

  await page.reload();
  await expect(page.locator(".learner-row", { hasText: "Maria Santos" })).toContainText("Finished");
});
