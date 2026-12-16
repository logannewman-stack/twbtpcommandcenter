"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  consumeLoginToken,
  createLoginLink,
  endSession,
  homeFor,
  peekLoginToken,
  requireMember,
  startSession,
} from "@/lib/auth";
import { safeEqual, sha256 } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { passwordEmail, signInEmail } from "@/lib/email/templates";
import { env } from "@/lib/env";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/password";
import type { Member } from "@/lib/types";

export type LoginState = { sent?: boolean; error?: string; devLink?: string };

/** Always answers the same way, so nobody can learn who is a member by typing emails. */
export async function requestSignInLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (env.demo) redirect("/"); // the preview has no sign in
  const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!parsed.success) return { error: "Please check that email address." };
  const email = parsed.data;

  // Gentle limit: at most five links in fifteen minutes for one email.
  const rows = await sql<Member[]>`select * from members where lower(email) = ${email} and status <> 'paused'`;
  const member = rows[0];
  if (member) {
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from login_tokens where member_id = ${member.id} and created_at > now() - interval '15 minutes'`;
    if (n < 5) {
      const link = await createLoginLink(member.id, "sign_in");
      await sendEmail({ to: member.email, memberId: member.id, kind: "sign_in", ...signInEmail({ firstName: member.first_name, link }) });
      if (!env.isProduction && env.emailProvider === "console") return { sent: true, devLink: link };
    }
  }
  return { sent: true };
}

export async function completeSignIn(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const memberId = await consumeLoginToken(String(form.get("token") ?? ""));
  if (!memberId) return { error: "This link has already been used or has expired." };
  await startSession(memberId);
  const [m] = await sql<{ role: Member["role"] }[]>`select role from members where id = ${memberId}`;
  redirect(homeFor(m ?? { role: "member" }));
}

/**
 * Preview access: Leah and the people in ADMIN_EMAIL can sign in with the shared PREVIEW_PASS
 * while email isn't set up yet. Off unless PREVIEW_PASS is set (and long). Members never can.
 */
export async function signInWithPreviewPass(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const pass = env.previewPass;
  if (!pass || env.demo) return { error: "Preview access is turned off." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const given = String(form.get("pass") ?? "");
  // Compare fixed length digests, so the check takes the same time whatever was typed.
  const passOk = safeEqual(sha256(given), sha256(pass));
  const listed = env.admins.some((a) => a.email === email);
  if (!passOk || !listed) {
    await new Promise((r) => setTimeout(r, 800));
    return { error: "That email and preview pass don't match." };
  }
  const [m] = await sql<{ id: string }[]>`select id from members where lower(email) = ${email} and role = 'admin'`;
  if (!m) return { error: "Your account isn't ready yet. Redeploy the site in Vercel so it's created, then try again." };
  await startSession(m.id);
  redirect("/");
}

export async function signOut() {
  await endSession();
  redirect(env.demo ? "/" : "/login");
}

// Passwords -------------------------------------------------------------------------------------

export type PasswordState = { error?: string; ok?: boolean; message?: string; sent?: boolean; devLink?: string };

/** Ten wrong passwords for one email in fifteen minutes, and that email waits. */
const MAX_FAILURES = 10;

const emailField = z.string().trim().toLowerCase().email().max(200);

export async function signInWithPassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  if (env.demo) redirect("/"); // the preview has no sign in
  const email = emailField.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  if (!email.success || !password) return { error: "Please enter your email and your password." };

  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from login_failures where email = ${email.data} and at > now() - interval '15 minutes'`;
  if (n >= MAX_FAILURES) {
    return { error: "That's a lot of tries. Please wait 15 minutes, or choose a new password with the link below." };
  }

  const [row] = await sql<(Member & { hash: string | null })[]>`
    select m.*, p.hash from members m left join member_passwords p on p.member_id = m.id
    where lower(m.email) = ${email.data} and m.status <> 'paused'`;
  const ok = await verifyPassword(password, row?.hash);
  if (!row || !ok) {
    await sql`insert into login_failures (email) values (${email.data})`;
    return {
      error: row && !row.hash
        ? "You haven't chosen a password yet. Use the button in your invitation email, or choose one with the link below."
        : "That email and password don't match. Check both, or choose a new password with the link below.",
    };
  }
  await sql`delete from login_failures where email = ${email.data}`;
  await sql`update members set status = 'active' where id = ${row.id} and status = 'invited'`;
  await startSession(row.id);
  redirect(homeFor(row));
}

/** "Forgot your password?" Always answers the same way, so nobody can learn who has an account. */
export async function requestPasswordLink(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  if (env.demo) redirect("/");
  const email = emailField.safeParse(form.get("email"));
  if (!email.success) return { error: "Please check that email address." };
  const [member] = await sql<Member[]>`select * from members where lower(email) = ${email.data} and status <> 'paused'`;
  if (member) {
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from login_tokens where member_id = ${member.id} and created_at > now() - interval '15 minutes'`;
    if (n < 5) {
      const link = await createLoginLink(member.id, "reset");
      await sendEmail({ to: member.email, memberId: member.id, kind: "password", ...passwordEmail({ firstName: member.first_name, link }) });
      if (!env.isProduction && env.emailProvider === "console") return { sent: true, devLink: link };
    }
  }
  return { sent: true };
}

/** From her invitation (or a password link): choose a password, and come straight in. */
export async function choosePassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  if (env.demo) redirect("/");
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const found = await peekLoginToken(token);
  if (!found) return { error: "This link has already been used or has expired. Ask for a fresh one below." };
  const problem = passwordProblem(password, found.member.email);
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "The two passwords don't match. Please type it the same way twice." };

  const hash = await hashPassword(password);
  const memberId = await consumeLoginToken(token);
  if (!memberId) return { error: "This link has already been used or has expired. Ask for a fresh one below." };
  await sql`
    insert into member_passwords (member_id, hash) values (${memberId}, ${hash})
    on conflict (member_id) do update set hash = excluded.hash, set_at = now()`;
  // A new password signs out anywhere else she was signed in.
  await sql`delete from sessions where member_id = ${memberId}`;
  await sql`delete from login_failures where email = ${found.member.email.toLowerCase()}`;
  await startSession(memberId);
  redirect(homeFor(found.member));
}

/** From her account page. Asks for the current password, if she has one. */
export async function changePassword(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const me = await requireMember({ clients: true });
  if (env.demo) return { error: "The preview has no passwords. Nothing was changed." };
  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const [row] = await sql<{ hash: string }[]>`select hash from member_passwords where member_id = ${me.id}`;
  if (row && !(await verifyPassword(current, row.hash))) return { error: "Your current password isn't right. Please try it again." };
  const problem = passwordProblem(password, me.email);
  if (problem) return { error: problem };
  if (password !== confirm) return { error: "The two new passwords don't match." };
  const hash = await hashPassword(password);
  await sql`
    insert into member_passwords (member_id, hash) values (${me.id}, ${hash})
    on conflict (member_id) do update set hash = excluded.hash, set_at = now()`;
  // Stay signed in here; sign out everywhere else.
  const here = (await cookies()).get(SESSION_COOKIE)?.value;
  await sql`delete from sessions where member_id = ${me.id} and id_hash <> ${here ? sha256(here) : ""}`;
  return { ok: true, message: row ? "Your new password is saved." : "Your password is saved. Sign in with it anytime." };
}
