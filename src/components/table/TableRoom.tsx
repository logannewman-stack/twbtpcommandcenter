import Link from "next/link";
import { canWrite } from "@/lib/auth";
import { questionForWeek } from "@/lib/data/program-data";
import { listPosts } from "@/lib/data/table";
import { ROOMS, room as roomInfo } from "@/lib/program";
import { now, weekOf } from "@/lib/time";
import type { Member } from "@/lib/types";
import { Composer } from "./Composer";
import { PostCard } from "./PostCard";
import { TableQuestion } from "./TableQuestion";
import { TableSide } from "./TableSide";

export async function TableRoom({ me, roomKey }: { me: Member; roomKey: string | null }) {
  const posts = await listPosts({ id: me.id, role: me.role, team: me.team }, roomKey);
  const info = roomKey ? roomInfo(roomKey) : null;
  const writable = canWrite(me);
  const today = now();
  // Leah's question for the week she is in: it turns over on Monday at 6 a.m. her time.
  const question = await questionForWeek(weekOf(today, me.time_zone));
  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">The Table</p>
        <h1 className="page-title">{info ? info.name : "Pull up a chair."}</h1>
        <p className="page-lede">
          {info
            ? info.hint
            : "Twenty practice owners who get it. Ask what you're wondering, share what's working, and be as vulnerable as you want to be."}
        </p>
      </header>
      <nav aria-label="Rooms at the Table" className="pills">
        <Link className="pill" href="/table" aria-current={roomKey === null ? "page" : undefined}>
          All rooms
        </Link>
        {ROOMS.map((r) => (
          <Link key={r.key} className="pill" href={`/table/${r.key}`} aria-current={roomKey === r.key ? "page" : undefined}>
            {r.name}
          </Link>
        ))}
      </nav>
      <div className="grid grid-main-side">
        <div className="stack">
          {question && <TableQuestion question={question} where="top" />}
          {writable && <Composer rooms={ROOMS.map((r) => ({ key: r.key, name: r.name, prompt: r.prompt, hint: r.hint }))} fixedRoom={roomKey ?? undefined} />}
          {roomKey === "heart" && (
            <p className="notice notice--soft small">What&apos;s shared here stays here. Emails only ever say there&apos;s a new post, never what it says.</p>
          )}
          {posts.length ? (
            posts.map((p) => <PostCard key={p.id} post={p} now={today} tz={me.time_zone} readOnly={!writable} />)
          ) : (
            <p className="empty">Nothing here yet. Be the first to pull up a chair.</p>
          )}
        </div>
        <TableSide me={me} question={question} />
      </div>
    </div>
  );
}
