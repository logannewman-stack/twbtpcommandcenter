"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { consumeLoginToken, createLoginLink, endSession, startSession } from "@/lib/auth";
import { safeEqual, sha256 } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { signInEmail } from "@/lib/email/templates";
import { env } from "@/lib/env";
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
  redirect("/");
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
