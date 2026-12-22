import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";
import { formatMonthDay } from "@/lib/time";
import { PasswordForm } from "./PasswordForm";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const me = await requireMember({ clients: true });
  const [pw] = await sql<{ set_at: Date }[]>`select set_at from member_passwords where member_id = ${me.id}`;
  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">Your account</p>
        <h1 className="page-title">How you sign in.</h1>
        <p className="page-lede">Your username is your email address. Change your password here anytime.</p>
      </header>
      <div className="grid grid-2">
        <section className="card stack-sm" aria-labelledby="who">
          <p className="label" id="who">
            Username
          </p>
          <p className="card-title" style={{ margin: 0, overflowWrap: "anywhere" }}>
            {me.email}
          </p>
          <p className="small" style={{ margin: 0 }}>
            To use a different email, write to Leah and she&apos;ll change it for you.
          </p>
          <p className="meta small" style={{ margin: "10px 0 0" }}>
            {env.demo ? "In the preview there are no passwords." : pw ? `Password chosen ${formatMonthDay(pw.set_at, me.time_zone)}.` : "No password chosen yet."}
          </p>
        </section>
        <section className="card" aria-labelledby="pw">
          <p className="label" id="pw">
            {pw ? "Change your password" : "Choose a password"}
          </p>
          <PasswordForm hasPassword={Boolean(pw)} />
        </section>
        <section className="card stack-sm" aria-labelledby="tour-again">
          <p className="label" id="tour-again">
            The tour
          </p>
          <p style={{ margin: 0 }}>A walk through {me.role === "client" ? "your courses and your room" : "every room"} and what you can do there, whenever you&apos;d like it.</p>
          <Link className="btn" href="/account?tour=1" style={{ alignSelf: "flex-start" }}>
            Take the tour
          </Link>
        </section>
      </div>
    </div>
  );
}
