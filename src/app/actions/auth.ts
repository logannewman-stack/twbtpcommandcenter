"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { consumeLoginToken, createLoginLink, endSession, startSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { signInEmail } from "@/lib/email/templates";
import { env } from "@/lib/env";
import type { Member } from "@/lib/types";

export type LoginState = { sent?: boolean; error?: string; devLink?: string };

/** Always answers the same way, so nobody can learn who is a member by typing emails. */
export async function requestSignInLink(_prev: LoginState, form: FormData): Promise<LoginState> {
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

export async function signOut() {
  await endSession();
  redirect("/login");
}
