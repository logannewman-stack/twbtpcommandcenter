/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { canWrite, requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { CAPACITIES, WALL_REACTION, capacity } from "@/lib/program";
import { signedUrls } from "@/lib/storage";
import { now, timeAgo } from "@/lib/time";
import { ReactionButton } from "@/components/table/ReactionButton";
import { AddToWall } from "@/components/wall/AddToWall";
import { WallItemActions } from "@/components/wall/WallItemActions";

export const metadata: Metadata = { title: "The Celebration Wall" };

const TABS = [
  { key: "vision", label: "Vision boards", lede: "Snap a photo of your board and share it. Seeing each other's dreams makes them feel more real." },
  { key: "gratitude", label: "Gratitude", lede: "One line, anytime. Little things count the most." },
  { key: "progress", label: "Progress", lede: "Small wins, tagged with the capacity they grew. Every one counts." },
] as const;

type Item = { id: string; member_id: string; first_name: string; kind: string; photo_path: string | null; body: string | null; word: string | null; capacity: string | null; hidden: boolean; created_at: Date };

export default async function WallPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const { tab: t } = await searchParams;
  const tab = TABS.find((x) => x.key === t) ?? TABS[0];
  const admin = me.role === "admin";
  const items = await sql<Item[]>`
    select w.id, w.member_id, m.first_name, w.kind, w.photo_path, w.body, w.word, w.capacity, w.hidden, w.created_at
    from wall_items w join members m on m.id = w.member_id
    where w.kind = ${tab.key} and (${admin} or not w.hidden)
    order by w.created_at desc limit 120`;
  const reactions = items.length
    ? await sql<{ target_id: string; member_id: string; first_name: string }[]>`
        select r.target_id, r.member_id, m.first_name from reactions r join members m on m.id = r.member_id
        where r.target_type = 'wall' and r.target_id in ${sql(items.map((i) => i.id))} order by r.created_at`
    : [];
  const photoKeys = items.map((i) => i.photo_path).filter(Boolean) as string[];
  const urls = await signedUrls(photoKeys);
  const urlFor = new Map(photoKeys.map((k, i) => [k, urls[i]]));
  const today = now();
  const writable = canWrite(me);

  const reactionFor = (id: string) => {
    const rs = reactions.filter((r) => r.target_id === id);
    const mine = rs.some((r) => r.member_id === me.id);
    const names = rs.filter((r) => r.member_id !== me.id).map((r) => r.first_name);
    return { mine, names: mine ? ["you", ...names] : names };
  };

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">The Celebration Wall</p>
        <h1 className="page-title">What we&apos;re dreaming, thankful for, and proud of.</h1>
      </header>
      {writable && <AddToWall capacities={CAPACITIES.map((c) => ({ key: c.key, label: c.full }))} initialKind={tab.key} />}
      <nav aria-label="Celebration Wall" className="pills">
        {TABS.map((x) => (
          <Link key={x.key} className="pill" href={x.key === "vision" ? "/wall" : `/wall?tab=${x.key}`} aria-current={tab.key === x.key ? "page" : undefined} scroll={false}>
            {x.label}
          </Link>
        ))}
      </nav>
      <p className="page-lede" style={{ marginTop: 0 }}>
        {tab.lede}
      </p>

      {items.length === 0 ? (
        <p className="empty">Nothing here yet. Be the first to share.</p>
      ) : tab.key === "vision" ? (
        <ul className="wall-grid" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {items.map((i) => {
            const r = reactionFor(i.id);
            return (
              <li key={i.id} className="card stack-sm" style={{ padding: 14, ...(i.hidden ? { opacity: 0.6 } : {}) }}>
                {i.photo_path && <img className="wall-photo" src={urlFor.get(i.photo_path)} alt={`${i.first_name}'s vision board`} loading="lazy" />}
                <div>
                  <div style={{ fontWeight: 600, color: "var(--navy)" }}>{i.first_name}</div>
                  {i.word && <div className="meta small">Word for 2027: {i.word}</div>}
                </div>
                <ReactionButton type="wall" id={i.id} label={WALL_REACTION} names={r.names} mine={r.mine} readOnly={!writable} />
                {(i.member_id === me.id || admin) && writable && <WallItemActions id={i.id} mine={i.member_id === me.id} admin={admin} hidden={i.hidden} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="grid grid-3" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {items.map((i, idx) => {
            const r = reactionFor(i.id);
            const cap = i.capacity ? capacity(i.capacity) : null;
            return (
              <li key={i.id} className={tab.key === "gratitude" ? `gratitude tone-${idx % 4} stack-sm` : "card stack-sm"} style={i.hidden ? { opacity: 0.6 } : undefined}>
                {cap && <span className="tag">{cap.full}</span>}
                <p style={tab.key === "progress" ? { color: "var(--navy)", fontSize: 17 } : undefined}>{i.body}</p>
                <p className="meta small" style={{ fontFamily: "var(--sans)", fontStyle: "normal" }}>
                  {i.first_name} · {timeAgo(i.created_at, today, me.time_zone)}
                </p>
                <ReactionButton type="wall" id={i.id} label={WALL_REACTION} names={r.names} mine={r.mine} readOnly={!writable} />
                {(i.member_id === me.id || admin) && writable && <WallItemActions id={i.id} mine={i.member_id === me.id} admin={admin} hidden={i.hidden} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
