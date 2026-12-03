import { sql } from "@/lib/db";
import { canSee, type LibraryItem } from "@/lib/library";
import { signedUrl } from "@/lib/storage";
import type { Member } from "@/lib/types";
import { CompassRose, Icon } from "@/components/Icons";

/** After the year and its 90 quiet days: one page to download everything that is hers. */
export async function KeepPage({ me }: { me: Member }) {
  const [bp] = await sql<{ pdf_path: string | null }[]>`select pdf_path from blueprints where member_id = ${me.id}`;
  const bpDownload = bp?.pdf_path ? await signedUrl(bp.pdf_path, { download: "My 2027 Becoming Blueprint.pdf" }) : null;
  const items = (await sql<LibraryItem[]>`select * from library_items where file_path is not null order by sort, title`).filter((i) => canSee(i, me));
  const library = await Promise.all(items.map(async (i) => ({ id: i.id, title: i.title, url: await signedUrl(i.file_path!, { download: `${i.title}.pdf` }) })));

  return (
    <div className="stack">
      <section className="card card--navy keep-hero" aria-labelledby="keep-title">
        <CompassRose />
        <p className="label">The Owners&rsquo; Lounge · 2027</p>
        <h1 className="display" id="keep-title" style={{ color: "var(--ivory)" }}>
          Your year, <em>to keep.</em>
        </h1>
        <p style={{ maxWidth: "54ch", margin: "10px 0 0", color: "rgba(251,248,242,0.86)" }}>
          Our year together has wrapped. Everything that&apos;s yours is here to download, for as long as you like. Thank you for every Friday.
        </p>
      </section>

      <div className="grid grid-2">
        <section className="card flex-col" aria-labelledby="keep-bp">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="blueprint" />
          </span>
          <h2 className="card-title" id="keep-bp">
            My Blueprint
          </h2>
          <p>Your Becoming Compass, your statement and every page Leah made for you.</p>
          <div className="push">
            {bpDownload ? (
              <a className="btn btn--primary" href={bpDownload}>
                <Icon name="download" />
                Download my Blueprint
              </a>
            ) : (
              <p className="small">There&apos;s no Blueprint on file. Leah can send it to you directly.</p>
            )}
          </div>
        </section>
        <section className="card flex-col" aria-labelledby="keep-notes">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="letter" />
          </span>
          <h2 className="card-title" id="keep-notes">
            My notes and posts
          </h2>
          <p>Your private notes, what you shared at the Table and on the Celebration Wall, in one file.</p>
          <div className="push">
            <a className="btn btn--primary" href="/lounge/me/export">
              <Icon name="download" />
              Download my notes and posts
            </a>
          </div>
        </section>
      </div>

      {library.length > 0 && (
        <section className="card" aria-labelledby="keep-library">
          <h2 className="card-title" id="keep-library" style={{ marginBottom: 12 }}>
            The Library
          </h2>
          <ul className="page-list">
            {library.map((l) =>
              l.url ? (
                <li key={l.id}>
                  <a href={l.url}>
                    <span className="pg-num">
                      <Icon name="book" />
                    </span>
                    <span className="pg-title">{l.title}</span>
                    <Icon name="download" />
                  </a>
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}
    </div>
  );
}
