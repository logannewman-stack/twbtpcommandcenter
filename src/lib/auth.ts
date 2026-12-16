import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "./db";
import { BASE_PATH, env, loungeUrl } from "./env";
import { randomToken, sha256 } from "./crypto";
import { phaseFor } from "./lifecycle";
import { PERSONAS, PREVIEW_COOKIE, personaFor } from "./preview";
import { now } from "./time";
import type { Member } from "./types";

export const SESSION_COOKIE = "lounge_session";
const SESSION_DAYS = 60;
export const SIGN_IN_MINUTES = 15;
export const INVITATION_DAYS = 14;

export const RESET_MINUTES = 60;
export type LinkPurpose = "sign_in" | "invitation" | "reset";

/**
 * Make a one use link. Sign in links last 15 minutes and sign her straight in. Invitation links
 * (14 days) and password links (one hour) open a page where she chooses her password.
 */
export async function createLoginLink(memberId: string, purpose: LinkPurpose): Promise<string> {
  const token = randomToken();
  const ms = purpose === "invitation" ? INVITATION_DAYS * 86_400_000 : purpose === "reset" ? RESET_MINUTES * 60_000 : SIGN_IN_MINUTES * 60_000;
  await sql`
    insert into login_tokens (token_hash, member_id, purpose, expires_at)
    values (${sha256(token)}, ${memberId}, ${purpose}, ${new Date(Date.now() + ms)})`;
  const page = purpose === "sign_in" ? "/auth/verify" : "/auth/welcome";
  return loungeUrl(`${page}?token=${encodeURIComponent(token)}`);
}

/** Who a link is for, without using it up (so the page can greet her by name). */
export async function peekLoginToken(token: string): Promise<{ member: Member; purpose: LinkPurpose } | null> {
  if (!token || token.length > 200) return null;
  const rows = await sql<(Member & { purpose: LinkPurpose })[]>`
    select m.*, t.purpose from login_tokens t join members m on m.id = t.member_id
    where t.token_hash = ${sha256(token)} and t.used_at is null and t.expires_at > now() and m.status <> 'paused'`;
  if (!rows[0]) return null;
  const { purpose, ...member } = rows[0];
  return { member: member as Member, purpose };
}

/** Where she lands after signing in: the Lounge, or her courses if courses are all she has. */
export function homeFor(m: Pick<Member, "role">): string {
  return m.role === "client" ? "/courses" : "/";
}

/** Use up a token. Returns the member id when the token is real, unused and not expired. */
export async function consumeLoginToken(token: string): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const rows = await sql<{ member_id: string }[]>`
    update login_tokens set used_at = now()
    where token_hash = ${sha256(token)} and used_at is null and expires_at > now()
    returning member_id`;
  if (!rows.length) return null;
  const memberId = rows[0].member_id;
  const ok = await sql<{ id: string }[]>`
    update members set status = case when status = 'invited' then 'active' else status end
    where id = ${memberId} and status <> 'paused'
    returning id`;
  return ok.length ? memberId : null;
}

/** Start a session. Only call from a Server Action or Route Handler (it sets a cookie). */
export async function startSession(memberId: string): Promise<void> {
  const id = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await sql`insert into sessions (id_hash, member_id, expires_at) values (${sha256(id)}, ${memberId}, ${expires})`;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "lax",
    path: BASE_PATH,
    expires,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  if (env.demo) {
    jar.delete({ name: PREVIEW_COOKIE, path: BASE_PATH });
    return;
  }
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) await sql`delete from sessions where id_hash = ${sha256(id)}`;
  jar.delete({ name: SESSION_COOKIE, path: BASE_PATH });
}

/**
 * In preview mode nobody signs in: everyone is one of the sample women (or Leah), chosen from the
 * preview bar and remembered in a cookie. Falls back to Leah if that woman was taken out.
 */
async function previewMember(): Promise<Member> {
  const jar = await cookies();
  const chosen = personaFor(jar.get(PREVIEW_COOKIE)?.value);
  const emails = [chosen.email, PERSONAS[PERSONAS.length - 1].email];
  const rows = await sql<Member[]>`
    select * from members where lower(email) in ${sql(emails)} and status <> 'paused'
    order by lower(email) = ${chosen.email} desc limit 1`;
  if (!rows[0]) throw new Error("The preview's sample women are missing.");
  return rows[0];
}

/** The signed in woman (or Leah), once per request. Paused accounts are signed out. */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  if (env.demo) return previewMember();
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const rows = await sql<Member[]>`
    select m.* from sessions s join members m on m.id = s.member_id
    where s.id_hash = ${sha256(id)} and s.expires_at > now() and m.status <> 'paused'`;
  const member = rows[0] ?? null;
  if (member && (!member.last_seen_at || Date.now() - member.last_seen_at.getTime() > 5 * 60_000)) {
    await sql`update members set last_seen_at = now() where id = ${member.id}`;
  }
  return member;
});

/**
 * The signed in person. Course clients may only open their courses and their account, so every
 * Lounge page and action turns them away unless it says `{ clients: true }`.
 */
export async function requireMember(opts: { clients?: boolean } = {}): Promise<Member> {
  const m = await getCurrentMember();
  if (!m) redirect("/login");
  if (m.role === "client" && !opts.clients) redirect("/courses");
  return m;
}

export async function requireAdmin(): Promise<Member> {
  const m = await requireMember();
  if (m.role !== "admin") redirect("/");
  return m;
}

/**
 * Leah herself (or anyone in ADMIN_EMAIL): an admin who is not on the team. Only she reads the
 * Concierge private lines, the notes women share with her, and the names on posts made without a name.
 */
export function isLeah(m: Pick<Member, "role" | "team"> | null | undefined): boolean {
  return !!m && m.role === "admin" && !m.team;
}

export async function requireLeah(): Promise<Member> {
  const m = await requireAdmin();
  if (!isLeah(m)) redirect("/desk");
  return m;
}

/**
 * Members who have moved to alumna can look and download, but not post. When the year wraps on
 * January 1 everyone moves there on their own, and 90 days later the Lounge becomes a download page.
 */
export function canWrite(m: Member): boolean {
  if (m.role === "admin") return true;
  return (m.status === "active" || m.status === "invited") && phaseFor(m, now()) === "open";
}

export async function requireWriter(opts: { clients?: boolean } = {}): Promise<Member> {
  const m = await requireMember(opts);
  if (!canWrite(m)) throw new Error("This account is read only.");
  return m;
}
