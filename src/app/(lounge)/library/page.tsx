import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { sql } from "@/lib/db";
import { applyFilter, canSee, isNew, LIBRARY_FILTERS, levelNote, type LibraryFilter, type LibraryItem } from "@/lib/library";
import { LIBRARY_GROUPS } from "@/lib/program";
import { signedUrl } from "@/lib/storage";
import { now, programMonth } from "@/lib/time";
import { fullName } from "@/lib/types";
import { SeenMarker } from "./SeenMarker";

export const metadata: Metadata = { title: "The Library" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const me = await requireMember();
  const { filter: f } = await searchParams;
  const filter = (LIBRARY_FILTERS.some((x) => x.key === f) ? f : "all") as LibraryFilter;
  const month = programMonth(now(), me.time_zone);

  const all = await sql<LibraryItem[]>`select * from library_items order by sort, title`;
  const visible = all.filter((i) => canSee(i, me));
  const shown = applyFilter(visible, filter, month);
  const lastVisit = me.library_seen_at;

  const links = await Promise.all(
    shown.map(async (i) => {
      if (!i.file_path) return { open: i.link_url, download: null };
      const name = `${i.title}.pdf`;
      return { open: await signedUrl(i.file_path), download: await signedUrl(i.file_path, { download: name }) };
    }),
  );

  const [bp] = await sql<{ pdf_path: string | null }[]>`select pdf_path from blueprints where member_id = ${me.id}`;
  const bpOpen = bp?.pdf_path ? await signedUrl(bp.pdf_path) : null;
  const bpDownload = bp?.pdf_path ? await signedUrl(bp.pdf_path, { download: "My 2027 Becoming Blueprint.pdf" }) : null;

  return (
    <div className="stack">
      <SeenMarker />
      <header className="page-head">
        <p className="label">The Library</p>
        <h1 className="page-title">Everything that&apos;s yours, in one place.</h1>
        <p className="page-lede">
          Open anything here, or download it to print. You won&apos;t use it all, and you&apos;re not supposed to. Pick one thing a month, or dive into all of it.
        </p>
      </header>

      <section className="card card--navy" aria-labelledby="my-blueprint">
        <div className="row" style={{ gap: 20, alignItems: "center" }}>
          <div className="cover cover--cream" style={{ width: 110, height: 140, margin: 0, fontSize: 17 }} aria-hidden="true">
            The Becoming Blueprint
          </div>
          <div className="stack-sm" style={{ flex: "1 1 240px" }}>
            <p className="label" style={{ margin: 0 }}>
              Made for you
            </p>
            <h2 className="card-title" id="my-blueprint">
              Your 2027 Becoming Blueprint
            </h2>
            <p className="meta" style={{ margin: 0 }}>
              Prepared for {fullName(me)}, with your Becoming Compass and your capacity scores.
            </p>
            {bpOpen ? (
              <div className="row">
                <a className="btn btn--primary" href={bpOpen} target="_blank" rel="noopener noreferrer">
                  Open my Blueprint
                </a>
                <a className="btn" href={bpDownload!}>
                  Download
                </a>
              </div>
            ) : (
              <p className="small" style={{ margin: 0 }}>
                Leah is preparing yours now. We&apos;ll email you the moment it&apos;s ready.
              </p>
            )}
          </div>
        </div>
      </section>

      <nav aria-label="Filter the Library" className="pills">
        {LIBRARY_FILTERS.map((x) => (
          <Link key={x.key} className="pill" href={x.key === "all" ? "/library" : `/library?filter=${x.key}`} aria-current={filter === x.key ? "page" : undefined} scroll={false}>
            {x.label}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <p className="empty">Nothing in this corner yet. New pieces show up here as the year unfolds.</p>
      ) : (
        <ul className="grid grid-3" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {shown.map((item, i) => {
            const fresh = isNew(item, lastVisit);
            const note = levelNote(item.levels);
            const group = LIBRARY_GROUPS.find((g) => g.key === item.group_key)?.label ?? "";
            return (
              <li key={item.id} className="card" style={{ display: "flex", flexDirection: "column" }}>
                <div className={`cover cover--${item.cover_tone}`} aria-hidden="true">
                  {item.title}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <p className="label" style={{ margin: 0 }}>
                    {group}
                  </p>
                  {fresh && (
                    <span className="row" style={{ gap: 6 }}>
                      <span className="dot" aria-hidden="true" />
                      <span className="small" style={{ color: "var(--gold-dark)", fontWeight: 600 }}>
                        New since your last visit
                      </span>
                    </span>
                  )}
                </div>
                <h2 className="card-title" style={{ fontSize: 24, marginTop: 6 }}>
                  {item.title}
                </h2>
                <p style={{ marginTop: 6 }}>{item.description}</p>
                {note && <p className="meta small">{note}</p>}
                <div className="row" style={{ marginTop: "auto", paddingTop: 10 }}>
                  {links[i].open && (
                    <a className="btn btn--primary btn--small" href={links[i].open!} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.title}`}>
                      Open
                    </a>
                  )}
                  {links[i].download && (
                    <a className="btn btn--small" href={links[i].download!} aria-label={`Download ${item.title}`}>
                      Download
                    </a>
                  )}
                  {!links[i].open && <span className="meta small">Coming soon</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="meta">New pieces show up here as the year unfolds. You&apos;ll see a small gold dot on anything added since your last visit.</p>
    </div>
  );
}
