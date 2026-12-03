import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { markRead, thread } from "@/lib/data/private-line";
import { signedUrl } from "@/lib/storage";
import { now } from "@/lib/time";
import { initials, type Member } from "@/lib/types";
import { Icon } from "@/components/Icons";
import { LineComposer } from "../LineComposer";
import { Thread } from "../Thread";

export const metadata: Metadata = { title: "Private line" };

export default async function LinePage({ params }: { params: Promise<{ member: string }> }) {
  const me = await requireAdmin();
  const { member } = await params;
  if (!/^[0-9a-f-]{36}$/.test(member)) notFound();
  const [her] = await sql<Member[]>`select * from members where id = ${member} and level = 'concierge'`;
  if (!her) notFound();
  const messages = await thread(her.id);
  await markRead(her.id, true);
  const photo = her.photo_path ? await signedUrl(her.photo_path) : null;
  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/private" className="back-link">
          <Icon name="arrow" className="flip" /> All private lines
        </Link>
        <h1 className="page-title" style={{ marginTop: 10 }}>
          {her.first_name} {her.last_name}
        </h1>
        <p className="page-lede">Her private line. Only you and {her.first_name} can read it.</p>
      </header>
      <section className="card line-card" aria-label={`Notes with ${her.first_name}`}>
        <Thread messages={messages} viewerIsLeah herName={her.first_name} herInitials={initials(her)} herPhoto={photo} now={now()} tz={me.time_zone} />
        <LineComposer to={her.first_name} memberId={her.id} />
      </section>
    </div>
  );
}
