import { createHash, randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import postgres from "postgres";

export const db = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, max: 2 });

/** Make a one time sign in link for a sample woman, as the emailed link would be. */
export async function signInLink(email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const [m] = await db<{ id: string }[]>`select id from members where lower(email) = ${email.toLowerCase()}`;
  if (!m) throw new Error(`No member ${email}`);
  await db`insert into login_tokens (token_hash, member_id, purpose, expires_at)
           values (${createHash("sha256").update(token).digest("hex")}, ${m.id}, 'sign_in', now() + interval '15 minutes')`;
  return `/lounge/auth/verify?token=${encodeURIComponent(token)}`;
}

export async function signIn(page: Page, email: string) {
  await page.goto(await signInLink(email));
  await page.waitForURL(/\/lounge$/);
  // The address changes before Welcome finishes arriving; wait for the page itself, not its loading shimmer.
  await expect(page.locator("main h1").first()).toBeVisible();
}

/** House copy rules: no dashes or hyphens (names and addresses aside), no "AI", nothing that scolds. */
export function copyProblems(text: string): string[] {
  const allowed = [/Pier Sixty-Six/g, /The Go-Giver/g, /\S+@\S+\.\w+/g, /https?:\/\/\S+/g, /\b\d{1,2}:\d{2}\b/g];
  let t = text;
  for (const re of allowed) t = t.replace(re, " ");
  const problems: string[] = [];
  for (const m of t.matchAll(/.{0,30}[‐-―−-].{0,30}/g)) problems.push(`dash: "${m[0].trim()}"`);
  for (const m of t.matchAll(/.{0,30}\bAI\b.{0,30}/g)) problems.push(`AI: "${m[0].trim()}"`);
  for (const m of t.matchAll(/.{0,20}\b(overdue|incomplete|you missed)\b.{0,20}/gi)) problems.push(`tone: "${m[0].trim()}"`);
  return problems;
}
