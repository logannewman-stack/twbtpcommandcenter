import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { peekLoginToken } from "@/lib/auth";
import { env } from "@/lib/env";
import { AuthCenter } from "../../AuthFrame";
import { ChoosePasswordForm } from "./ChoosePasswordForm";

export const metadata: Metadata = { title: "Choose your password" };

// Her invitation (or a password link) lands here. Looking at the page never uses the link up: only
// saving a password does, so email scanners that open links ahead of her can't spoil it.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (env.demo) redirect("/"); // the preview has no sign in
  const { token = "" } = await searchParams;
  const found = await peekLoginToken(token);
  if (!found) {
    return (
      <AuthCenter>
        <div className="stack-sm" role="alert">
          <h1 className="card-title">Let&apos;s get you a fresh link.</h1>
          <p style={{ margin: 0 }}>This link has already been used or has expired. If you already chose a password, just sign in.</p>
          <Link className="btn btn--primary btn--lg btn--block" href="/login">
            Sign in
          </Link>
          <Link className="btn btn--lg btn--block" href="/auth/forgot">
            Email me a new link
          </Link>
        </div>
      </AuthCenter>
    );
  }
  const { member, purpose } = found;
  const first = purpose === "invitation";
  return (
    <AuthCenter>
      <h1 className="card-title">{first ? `Welcome, ${member.first_name}.` : "Choose a new password."}</h1>
      <p style={{ margin: "0 0 14px" }}>
        {first
          ? "One last step: choose a password. You'll use it with your username each time you sign in."
          : "Choose a new password. You'll use it with your username each time you sign in."}
      </p>
      <ChoosePasswordForm token={token} email={member.email} submit={first ? "Save and come in" : "Save my new password"} />
    </AuthCenter>
  );
}
