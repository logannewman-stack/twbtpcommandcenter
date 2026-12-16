import Link from "next/link";
import { CompassRose } from "@/components/Icons";

/** The front door: a navy welcome on one side, the sign in card on the other. Stacks on phones. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-hero">
        <CompassRose />
        <div>
          <p className="eyebrow">Leah Roling Coaching</p>
          <h1>
            The Owners&rsquo; <em>Lounge</em>
          </h1>
        </div>
        <p className="promise">A room of your own with Leah, for the woman behind the practice. Your courses, your year, and everything made for you, in one private place.</p>
        <p className="dates">
          <span>The Owners&rsquo; Lounge</span>
          <span>Courses with Leah</span>
          <span>Private, and just for you</span>
        </p>
      </section>
      <main className="auth-panel" id="main">
        <div className="auth-card">{children}</div>
        <p className="auth-foot">
          <Link href="/privacy">How we look after your privacy</Link>
        </p>
      </main>
    </div>
  );
}

/** A single centered card on navy, for the moment she arrives from her email. */
export function AuthCenter({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth auth--center" id="main">
      <CompassRose />
      <div className="auth-card">
        <p className="eyebrow-dark">The Owners&rsquo; Lounge</p>
        {children}
      </div>
    </main>
  );
}
