import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Privacy" };

// Draft wording for Leah to approve (spec section 13). Public, so a woman can read it before she signs in.
export default function PrivacyPage() {
  const write = env.emailReplyTo ? (
    <a href={`mailto:${env.emailReplyTo}?subject=My%20Owners%27%20Lounge%20information`}>write to Leah</a>
  ) : (
    "write to Leah"
  );
  return (
    <main className="center-page" style={{ alignItems: "flex-start" }}>
      <article className="stack" style={{ width: "100%", maxWidth: 680 }}>
        <header className="page-head">
          <p className="label">The Owners&rsquo; Lounge</p>
          <h1 className="page-title">Your privacy, in plain words.</h1>
          <p className="page-lede">You&apos;ll share real things here. This is what we keep, who sees it, and how to have it removed.</p>
        </header>

        <section className="card stack-sm">
          <h2 className="card-title">What we keep</h2>
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
            <li>Your name, email, level and payment plan from enrollment. Card details stay with the checkout provider; we never see them.</li>
            <li>Your Capacity Assessment answers and scores, and your Becoming Blueprint.</li>
            <li>What you write and share: Get to Know Me answers, Blueprint notes, posts and replies, Celebration Wall photos and words, Book Club actions and notes to other women.</li>
            <li>Photos you upload. We resize them and remove the location and camera details your phone adds.</li>
            <li>When you last stopped by, so Leah knows when to send a little love.</li>
          </ul>
        </section>

        <section className="card stack-sm">
          <h2 className="card-title">Who sees it</h2>
          <p>
            <strong>The other women</strong> see your Get to Know Me answers, your posts, replies and Wall items, and your Book Club action if you choose to share it.
          </p>
          <p>
            <strong>They never see</strong> your level, your scores or Blueprint, your private notes, your email address, your Becoming Scent answers, or who wrote a post shared
            without a name. If you keep your &ldquo;hardest part&rdquo; answer anonymous, it only appears among at least two others, never beside your name.
          </p>
          <p>
            <strong>Leah</strong> sees what the women see, plus your scores, your Blueprint, any notes you choose to share with her, and the name on posts shared without a
            name, so she can care for you.
          </p>
          <p>
            <strong>Leah also sees how your year is going</strong>, the same picture you see in My Year: your first steps, your one thing each month, Book Club, and how
            often you post and share. She never sees a note you keep to yourself.
          </p>
          <p>
            <strong>Leah&apos;s team</strong>, the few people who help her run the Lounge, see her Desk, so they can help with uploads and invitations. They never
            see a private line, your room, notes you share with Leah, or who wrote a post shared without a name.
          </p>
          <p>
            <strong>A private line with Leah</strong>, part of The Concierge Year and of coaching with her, is read by you and Leah alone.
          </p>
          <p>
            <strong>Your room</strong>, My Room, is yours and Leah&apos;s alone: what she shares with you there, what you add, your answers and what you tick
            done. The other women and Leah&apos;s team never see it. Its emails only give a title.
          </p>
          <p>
            <strong>A group</strong> you&apos;re in is read only by the people in it, Leah and her team. Nothing written in a group shows up anywhere else.
          </p>
          <p>
            <strong>The person who looks after the site for Leah</strong> can reach the database to keep everything running. They don&apos;t read your words.
          </p>
        </section>

        <section className="card stack-sm">
          <h2 className="card-title">How we keep it safe</h2>
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
            <li>The Owners&rsquo; Lounge is private. Nothing inside shows up in search engines, and every page asks you to sign in.</li>
            <li>Blueprints and photos open through links that expire, never public addresses.</li>
            <li>You sign in with your email and a password only you know. We never email a password, and we keep only a scrambled version of it that can&apos;t be turned back into the real one.</li>
            <li>Hold in My Heart stays inside the Lounge. Emails only ever say there is something new.</li>
            <li>No ads, no tracking and nothing sold. The only cookie keeps you signed in.</li>
            <li>The site, the database and email run with trusted providers (Vercel, Supabase and Resend), with a backup each day.</li>
          </ul>
        </section>

        <section className="card stack-sm">
          <h2 className="card-title">Your choices</h2>
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
            <li>Turn each kind of email on or off in Get to Know Me, or take a quiet week.</li>
            <li>Edit or delete your own posts, replies and Wall items any time.</li>
            <li>Download your Blueprint, your notes and everything you&apos;ve written, any time, from Get to Know Me.</li>
            <li>
              To have your account and everything you wrote removed, {write}. It&apos;s done within 30 days, and the last copies leave our backups shortly after.
            </li>
          </ul>
        </section>

        <p className="meta small">
          Questions about any of this? Leah is always glad to talk. <Link href="/">Back to The Owners&rsquo; Lounge</Link>
        </p>
      </article>
    </main>
  );
}
