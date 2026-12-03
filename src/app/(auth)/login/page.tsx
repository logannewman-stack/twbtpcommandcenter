import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentMember()) redirect("/");
  return (
    <main className="center-page">
      <div className="center-card stack">
        <div style={{ textAlign: "center" }}>
          <p className="label">Leah Roling Coaching</p>
          <h1 className="page-title">The Owners&apos; Lounge</h1>
          <p className="meta">The Woman Behind the Practice · 2027</p>
        </div>
        <div className="card">
          <LoginForm />
        </div>
        <p className="meta" style={{ textAlign: "center" }}>
          No passwords to remember. We&apos;ll email you a link that signs you in.
        </p>
        <p className="meta small" style={{ textAlign: "center" }}>
          <Link href="/privacy">How we look after your privacy</Link>
        </p>
      </div>
    </main>
  );
}
