import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember, canWrite } from "@/lib/auth";
import { sql } from "@/lib/db";
import { STATE_NAMES } from "@/lib/meet";
import { MONTH_NAMES } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { Avatar } from "@/components/Avatar";
import { SendNote } from "@/components/SendNote";

export const metadata: Metadata = { title: "Meet the Twenty" };

type Row = Record<string, string | number | boolean | string[] | null>;

const QUESTIONS: [string, string][] = [
  ["practice", "Her practice"],
  ["years_in_dentistry", "Years in dentistry"],
  ["kids_names", "Kids"],
  ["pets", "Pets"],
  ["candy", "Favorite candy"],
  ["favorite_color", "Favorite color"],
  ["favorite_movie", "Favorite movie"],
  ["coffee_order", "Coffee order"],
  ["song", "A song that gets her going"],
  ["perfect_saturday", "Her perfect Saturday"],
  ["vacation_spot", "Favorite vacation spot"],
  ["surprising_fact", "Something you'd be surprised to learn"],
  ["enneagram", "Enneagram"],
  ["human_design", "Human Design"],
  ["love_language", "Love language"],
  ["recharge", "How she recharges"],
  ["why_dentistry", "Why she chose dentistry"],
  ["ask_me_about", "Ask her about"],
  ["book_that_changed", "A book that changed her"],
  ["best_advice", "The best advice she's been given"],
  ["hope_this_year", "What she hopes this year gives her"],
];

export default async function MemberCard({ params }: { params: Promise<{ member: string }> }) {
  const me = await requireMember();
  const { member } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(member)) notFound();
  // Only the shared answers. Never her level, email, scent intake or an anonymous "hardest part".
  const [m] = await sql<{ id: string; first_name: string; last_name: string; photo_path: string | null }[]>`
    select id, first_name, last_name, photo_path from members
    where id = ${member} and role = 'member' and status in ('invited', 'active', 'alumna')`;
  if (!m) notFound();
  const [p] = await sql<Row[]>`
    select city, state, practice, birthday_month, birthday_day, years_in_dentistry, kids_count, kids_names, pets, candy,
           favorite_color, favorite_movie, coffee_order, song, perfect_saturday, vacation_spot, surprising_fact, enneagram,
           human_design, love_language, recharge, why_dentistry, why_dentistry_themes, ask_me_about, book_that_changed,
           best_advice, hope_this_year,
           case when hardest_part_anonymous then null else hardest_part end as hardest_part
    from profiles where member_id = ${m.id}`;
  const photo = m.photo_path ? await signedUrl(m.photo_path) : null;
  const where = p ? [p.city, p.state ? STATE_NAMES[String(p.state)] : null].filter(Boolean).join(", ") : "";
  const answers = p
    ? QUESTIONS.map(([k, label]) => {
        let v = p[k];
        if (k === "enneagram" && v) v = v === "not_sure" ? "Not sure yet" : `Type ${v}`;
        if (k === "kids_names" && !v && p.kids_count !== null) v = String(p.kids_count);
        if (k === "why_dentistry" && !v && Array.isArray(p.why_dentistry_themes) && p.why_dentistry_themes.length) v = p.why_dentistry_themes.join(", ");
        return [label, v] as const;
      }).filter(([, v]) => v !== null && v !== "" && v !== undefined)
    : [];
  const isMe = me.id === m.id;

  return (
    <div className="stack">
      <Link href="/meet" className="small">
        Back to Meet the Twenty
      </Link>
      <header className="row" style={{ gap: 18, flexWrap: "nowrap" }}>
        <Avatar initials={(m.first_name[0] + (m.last_name[0] ?? "")).toUpperCase()} photoUrl={photo} size="lg" />
        <div>
          <h1 className="page-title">
            {m.first_name} {m.last_name}
          </h1>
          {where && <p className="meta">{where}</p>}
          {p?.birthday_month && p?.birthday_day ? <p className="meta">Birthday: {MONTH_NAMES[Number(p.birthday_month) - 1]} {String(p.birthday_day)}</p> : null}
        </div>
      </header>

      <div className="grid grid-main-side">
        <section className="card" aria-label={`${m.first_name}'s answers`}>
          {answers.length ? (
            <dl className="stack-sm" style={{ margin: 0 }}>
              {answers.map(([label, v]) => (
                <div key={label} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                  <dt className="label" style={{ marginBottom: 2 }}>
                    {label}
                  </dt>
                  <dd style={{ margin: 0, color: "var(--navy)", whiteSpace: "pre-wrap" }}>{String(v)}</dd>
                </div>
              ))}
              {p?.hardest_part && (
                <div>
                  <dt className="label" style={{ marginBottom: 2 }}>
                    The hardest part, in her words
                  </dt>
                  <dd className="quote" style={{ margin: 0 }}>
                    {String(p.hardest_part)}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="empty">{isMe ? "You haven't shared answers yet. Whenever you're ready." : `${m.first_name} hasn't shared answers yet.`}</p>
          )}
          {isMe && (
            <Link className="btn" href="/me" style={{ marginTop: 16 }}>
              Edit my answers
            </Link>
          )}
        </section>
        {!isMe && canWrite(me) && (
          <section className="card" aria-labelledby="note">
            <p className="label" id="note">
              Send {m.first_name} a note
            </p>
            <p className="small">A birthday wish, a thank you, or just thinking of you. She&apos;ll get it by email.</p>
            <SendNote toId={m.id} toName={m.first_name} />
          </section>
        )}
      </div>
    </div>
  );
}
