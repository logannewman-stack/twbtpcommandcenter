import type { Metadata } from "next";
import Link from "next/link";
import { isLeah, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getMonths, getSetting } from "@/lib/data/program-data";
import { buildFridaySummary } from "@/lib/data/summary";
import { listPosts } from "@/lib/data/table";
import { privateLineUnread } from "@/lib/data/private-line";
import { env } from "@/lib/env";
import { realWomenCount, sampleWomenCount } from "@/lib/sample-women";
import { Icon } from "@/components/Icons";
import { fridaySummaryEmail } from "@/lib/email/templates";
import type { LibraryItem } from "@/lib/library";
import { CAPACITIES, LEVELS, LIBRARY_GROUPS, MONTH_NAMES, PAYMENT_PLANS, SEASON_NAMES, levelLabel, seasonOf } from "@/lib/program";
import { formatMonthDay, isoDate, mondayOf, now, programMonth, timeAgo, zonedParts, zonedToUtc } from "@/lib/time";
import type { Member } from "@/lib/types";
import {
  addMember,
  makeBuddyPairs,
  postWeeklyQuestion,
  resendInvitation,
  saveDefaultJoinLink,
  saveLibraryItem,
  saveSummaryNote,
  updateMember,
  uploadBlueprint,
  addSampleWomen,
  clearSampleWomen,
} from "@/app/actions/desk";
import { DeskButton, DeskForm } from "./DeskForm";
import { MonthNoteForm, SessionForm, type DeskMonth } from "./MonthForms";

export const metadata: Metadata = { title: "Leah's Desk" };

type Row = Member & {
  assessed_at: Date | null;
  assessments: number;
  bp_pdf: boolean;
  bp_uploaded_at: Date | null;
  gtkm_filled: number;
  birthday_month: number | null;
  birthday_day: number | null;
  scent_preferences: string | null;
  delivery_address: string | null;
};

const GTKM_FIELDS = 14;

export default async function DeskPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const me = await requireAdmin();
  const leah = isLeah(me);
  const { preview } = await searchParams;
  const tz = me.time_zone;
  const today = now();
  const month = programMonth(today, tz);
  const season = seasonOf(month);
  const months = await getMonths();

  const rows = await sql<Row[]>`
    select m.*,
      (select max(taken_at) from assessments a where a.member_id = m.id) as assessed_at,
      (select count(*)::int from assessments a where a.member_id = m.id) as assessments,
      (b.pdf_path is not null) as bp_pdf, b.uploaded_at as bp_uploaded_at,
      num_nonnulls(nullif(p.city, ''), nullif(p.practice, ''), p.birthday_month, p.years_in_dentistry, nullif(p.candy, ''),
        nullif(p.coffee_order, ''), p.enneagram, nullif(p.love_language, ''), nullif(p.why_dentistry, ''), nullif(p.hardest_part, ''),
        nullif(p.ask_me_about, ''), nullif(p.hope_this_year, ''), nullif(p.perfect_saturday, ''), nullif(p.surprising_fact, '')) as gtkm_filled,
      p.birthday_month, p.birthday_day, p.scent_preferences, p.delivery_address
    from members m
    left join blueprints b on b.member_id = m.id
    left join profiles p on p.member_id = m.id
    where m.role = 'member'
    order by m.first_name, m.last_name`;
  const current = rows.filter((r) => r.status === "active" || r.status === "invited");

  const buddyRows = await sql<{ group_no: number; member_id: string; first_name: string }[]>`
    select b.group_no, b.member_id, m.first_name from buddies b join members m on m.id = b.member_id
    where b.season = ${season} order by b.group_no, m.first_name`;
  const groups = new Map<number, { id: string; name: string }[]>();
  for (const b of buddyRows) groups.set(b.group_no, [...(groups.get(b.group_no) ?? []), { id: b.member_id, name: b.first_name }]);
  const buddyOf = (id: string) => {
    const g = [...groups.values()].find((x) => x.some((p) => p.id === id));
    return g ? g.filter((p) => p.id !== id).map((p) => p.name).join(" and ") : null;
  };

  // Who might love a note: no visit in 14 days or more (or not yet signed in).
  const fourteen = new Date(today.getTime() - 14 * 86_400_000);
  const quiet = current
    .filter((r) => r.last_seen_at === null || r.last_seen_at < fourteen)
    .sort((a, b) => (a.last_seen_at?.getTime() ?? 0) - (b.last_seen_at?.getTime() ?? 0));

  // Birthdays in the next seven days, Leah's time.
  const p = zonedParts(today, tz);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + i));
    return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), i };
  });
  const birthdays = current
    .map((r) => ({ r, at: week.find((w) => w.month === r.birthday_month && w.day === r.birthday_day) }))
    .filter((x) => x.at)
    .sort((a, b) => a.at!.i - b.at!.i);

  const heart = await listPosts({ id: me.id, role: "admin", team: me.team }, "heart", 12);
  const hidden = await sql<{ kind: string; id: string; post_id: string; body: string; first_name: string; created_at: Date }[]>`
    (select 'post' as kind, p.id, p.id as post_id, p.body, m.first_name, p.created_at from posts p join members m on m.id = p.member_id where p.hidden)
    union all
    (select 'reply' as kind, r.id, r.post_id, r.body, m.first_name, r.created_at from replies r join members m on m.id = r.member_id where r.hidden)
    order by created_at desc limit 10`;

  const sharedNotes = await sql<{ id: string; month: number; body: string; updated_at: Date; first_name: string; last_name: string }[]>`
    select n.id, n.month, n.body, n.updated_at, m.first_name, m.last_name from notes n join members m on m.id = n.member_id
    where ${leah} and n.shared_with_leah and length(trim(n.body)) > 0 order by n.updated_at desc limit 20`;

  const library = await sql<LibraryItem[]>`select * from library_items order by group_key, sort, title`;
  const defaultJoin = await getSetting<string>("default_join_link", "");
  const [question] = await sql<{ body: string; week_of: string }[]>`
    select body, to_char(week_of, 'YYYY-MM-DD') as week_of from weekly_questions where week_of = ${mondayOf(today, tz)}`;

  // Friday summary preview for the coming Friday at 6 a.m.
  const ahead = (5 - p.weekday + 7) % 7 || (p.hour >= 6 ? 7 : 0);
  const fri = new Date(Date.UTC(p.year, p.month - 1, p.day + ahead));
  const friday = isoDate(fri.getUTCFullYear(), fri.getUTCMonth() + 1, fri.getUTCDate());
  const previewMember = current.find((r) => r.id === preview) ?? current.find((r) => r.status === "active") ?? current[0] ?? null;
  const previewAt = previewMember ? zonedToUtc(fri.getUTCFullYear(), fri.getUTCMonth() + 1, fri.getUTCDate(), 6, 0, previewMember.time_zone) : null;
  const summary = previewMember && previewAt ? fridaySummaryEmail(await buildFridaySummary(previewMember, previewAt)) : null;
  const [summaryNote] = await sql<{ body: string }[]>`select body from summary_notes where week_of = ${friday}`;

  const deskMonths: DeskMonth[] = months.map((m) => {
    const c = zonedParts(m.session_at, "America/Chicago");
    return {
      month: m.month,
      label: MONTH_NAMES[m.month - 1],
      leah_note: m.leah_note ?? "",
      session_local: `${isoDate(c.year, c.month, c.day)}T${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}`,
      session_minutes: m.session_minutes,
      join_link: m.join_link ?? "",
      replay_link: m.replay_link ?? "",
      theme: m.theme,
      theme_title: m.theme_title,
      one_line: m.one_line,
      book: m.book ?? "",
      book_author: m.book_author ?? "",
      bonus_book: m.bonus_book ?? "",
      pages: m.blueprint_pages.map((x) => `${x.title} | ${x.page}`).join("\n"),
    };
  });

  const scentRows = rows.filter((r) => r.level !== "becoming" && (r.scent_preferences || r.delivery_address));
  const scentMissing = current.filter((r) => r.level !== "becoming" && !r.scent_preferences);

  // At a glance
  const sevenDays = new Date(today.getTime() - 7 * 86_400_000);
  const visitedThisWeek = current.filter((r) => r.last_seen_at && r.last_seen_at > sevenDays).length;
  const invited = current.filter((r) => r.status === "invited").length;
  const blueprintsReady = current.filter((r) => r.bp_pdf).length;
  const unreadLines = await privateLineUnread(me);
  const nextMonth = months.find((m) => m.session_at.getTime() + m.session_minutes * 60_000 > today.getTime());
  const nextHasLink = Boolean(nextMonth?.join_link || defaultJoin);
  const samples = await sampleWomenCount(sql);
  const realWomen = samples ? 0 : await realWomenCount(sql);

  return (
    <div className="stack">
      <header className="page-head">
        <p className="label">Leah&apos;s Desk</p>
        <h1 className="page-title">Everything you need to care for the twenty.</h1>
        <p className="page-lede">{leah ? "Only you and your team see this page." : "Leah and her team see this page. Private lines and notes shared with Leah stay hers."}</p>
        <div className="row" style={{ marginTop: 18 }}>
          <Link className="btn btn--primary" href="/desk/women">
            <Icon name="progress" />
            See everyone&apos;s year
          </Link>
          <Link className="btn" href="/desk/courses">
            <Icon name="course" />
            Courses
          </Link>
          <Link className="btn" href="/desk/people">
            <Icon name="people" />
            People and invitations
          </Link>
        </div>
      </header>

      <section className="desk-stats" aria-label="At a glance">
        <div className="card stat-tile">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="meet" />
          </span>
          <div className="big-number">{current.length}</div>
          <div className="stat-label">{invited ? `women in the Lounge, ${invited} still invited` : "women in the Lounge"}</div>
        </div>
        <div className="card stat-tile">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="home" />
          </span>
          <div className="big-number">{visitedThisWeek}</div>
          <div className="stat-label">stopped by in the last seven days</div>
        </div>
        <div className="card stat-tile">
          <span className="tile-icon" aria-hidden="true">
            <Icon name="blueprint" />
          </span>
          <div className="big-number">
            {blueprintsReady}
            <small> of {current.length}</small>
          </div>
          <div className="stat-label">Blueprints ready</div>
        </div>
        {leah ? (
          <Link className={`card card--link stat-tile${unreadLines ? " stat-tile--alert" : ""}`} href="/private">
            <span className="tile-icon" aria-hidden="true">
              <Icon name="letter" />
            </span>
            <div className="big-number">{unreadLines}</div>
            <div className="stat-label">{unreadLines === 1 ? "private note waiting for you" : "private notes waiting for you"}</div>
          </Link>
        ) : (
          <Link className="card card--link stat-tile" href="/desk/people?show=waiting">
            <span className="tile-icon" aria-hidden="true">
              <Icon name="people" />
            </span>
            <div className="big-number">{invited}</div>
            <div className="stat-label">{invited === 1 ? "woman invited, not in yet" : "women invited, not in yet"}</div>
          </Link>
        )}
      </section>
      {/* In the preview the sample women stay put, since everyone looking around shares them. */}
      {env.demo ? null : samples > 0 ? (
        <section className="card card--gold sample-card" aria-labelledby="samples">
          <div>
            <p className="label" id="samples">
              Sample women are in the Lounge
            </p>
            <p style={{ margin: 0 }}>
              {samples} sample women are here so you can see every room lived in. They never get email. Take them out before you invite
              anyone, and everything they posted goes with them.
            </p>
          </div>
          <DeskButton
            run={clearSampleWomen}
            label="Remove the sample women"
            className="btn btn--primary"
            confirmText="Remove all the sample women and everything they posted?"
          />
        </section>
      ) : realWomen === 0 ? (
        <section className="card sample-card" aria-labelledby="samples">
          <div>
            <p className="label" id="samples">
              See it lived in
            </p>
            <p style={{ margin: 0 }}>
              Nobody has joined yet. Add twenty sample women, with posts, Wall photos, Book Club and Blueprints, to walk through every
              room the way the women will. One click takes them out again.
            </p>
          </div>
          <DeskButton run={addSampleWomen} label="Add sample women" className="btn btn--primary" />
        </section>
      ) : null}
      {nextMonth && !nextHasLink && (
        <p className="notice">
          The {MONTH_NAMES[nextMonth.month - 1]} session has no join link yet. Add one under Set session dates and links, or set the recurring link.
        </p>
      )}

      {/* Quick actions --------------------------------------------------------------------- */}
      <section aria-labelledby="quick" className="stack-sm">
        <h2 className="label" id="quick">
          Quick actions
        </h2>
        <div className="grid grid-2">
          <Disclosure title="Upload a Blueprint" hint="Her PDF, scores, statement and true north. She gets her “Blueprint ready” email.">
            <DeskForm action={uploadBlueprint} submit="Save her Blueprint" clearOnSave>
              <label className="field">
                <span>Who is it for?</span>
                <select name="member_id" required defaultValue="">
                  <option value="" disabled>
                    Choose her
                  </option>
                  {current.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.first_name} {r.last_name}
                      {r.bp_pdf ? " (has one)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Her Blueprint PDF</span>
                <small>Leave empty to change only the details below.</small>
                <input type="file" name="pdf" accept="application/pdf" />
              </label>
              <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="field-label">Her scores (5 to 25)</legend>
                <small>Only needed if they differ from her assessment. Fill all five or none.</small>
                <div className="form-grid form-grid-2" style={{ marginTop: 6 }}>
                  {CAPACITIES.map((c) => (
                    <label key={c.key} className="field">
                      <span>{c.label}</span>
                      <input type="number" name={`score_${c.key}`} min={5} max={25} inputMode="numeric" />
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                <span>Her Becoming Statement</span>
                <textarea name="statement" rows={3} maxLength={600} placeholder="I am becoming a woman who…" />
              </label>
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span>Her true north</span>
                  <select name="true_north" defaultValue="">
                    <option value="">Leave as is</option>
                    {CAPACITIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.full}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>One line about it</span>
                  <input type="text" name="true_north_line" maxLength={200} />
                </label>
              </div>
              <label className="field">
                <span>Her word for the year</span>
                <small>Leave empty to keep what she has.</small>
                <input type="text" name="word" maxLength={30} />
              </label>
              <label className="check">
                <input type="checkbox" name="notify" defaultChecked /> Send her the &ldquo;Blueprint ready&rdquo; email
              </label>
            </DeskForm>
          </Disclosure>

          <Disclosure title="Post this month's note" hint="Shows as “A note from Leah” on the Welcome page.">
            <MonthNoteForm months={deskMonths} current={month} />
          </Disclosure>

          <Disclosure title="Post this week's question" hint={question ? `This week: “${question.body}”` : "Shows at the Table and in the Friday summary."}>
            <DeskForm action={postWeeklyQuestion} submit="Post the question" clearOnSave>
              <label className="field">
                <span>The question</span>
                <textarea name="question" rows={2} maxLength={300} required />
              </label>
              <label className="field">
                <span>For the week of</span>
                <input type="date" name="week_of" defaultValue={mondayOf(today, tz)} />
              </label>
            </DeskForm>
          </Disclosure>

          <Disclosure title="Add to the Library" hint="A PDF or a link, the group, who sees it and which months it is a pick.">
            <DeskForm action={saveLibraryItem} submit="Add it" clearOnSave>
              <LibraryFields />
            </DeskForm>
          </Disclosure>

          <Disclosure title="Set session dates and links" hint="Changes reach every subscribed calendar on its next refresh.">
            <div className="stack">
              <SessionForm months={deskMonths} current={month} />
              <DeskForm action={saveDefaultJoinLink} submit="Save the recurring link">
                <label className="field">
                  <span>Recurring join link</span>
                  <small>Used for every session that doesn&apos;t have its own.</small>
                  <input type="url" name="default_join_link" defaultValue={defaultJoin} placeholder="https://zoom.us/j/…" />
                </label>
              </DeskForm>
            </div>
          </Disclosure>
        </div>
      </section>

      {/* Care ---------------------------------------------------------------------------- */}
      <div className="grid grid-2">
        <section className="card" aria-labelledby="love-note">
          <p className="label" id="love-note">
            Who might love a note from you
          </p>
          {quiet.length ? (
            <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {quiet.map((r) => (
                <li key={r.id} className="row-between" style={{ flexWrap: "nowrap" }}>
                  <span style={{ flex: "1 1 auto", minWidth: 0 }}>
                    <strong style={{ color: "var(--navy)", fontWeight: 500 }}>
                      {r.first_name} {r.last_name}
                    </strong>
                    <br />
                    <span className="meta small">{r.last_seen_at ? `Last stopped by ${timeAgo(r.last_seen_at, today, tz)}` : "Hasn't opened her invitation yet"}</span>
                  </span>
                  {r.last_seen_at ? (
                    <Link className="btn btn--small" href={`/meet/${r.id}#note`}>
                      Send a note
                    </Link>
                  ) : (
                    <DeskButton run={resendInvitation.bind(null, r.id)} label="Resend invitation" />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Everyone has stopped by in the last two weeks.</p>
          )}
        </section>

        <section className="card" aria-labelledby="bdays">
          <p className="label" id="bdays">
            Birthdays this week
          </p>
          {birthdays.length ? (
            <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {birthdays.map(({ r, at }) => (
                <li key={r.id} className="row-between">
                  <span>
                    <strong style={{ color: "var(--navy)", fontWeight: 500 }}>{r.first_name}</strong>{" "}
                    <span className="meta">
                      {at!.i === 0 ? "today" : at!.i === 1 ? "tomorrow" : `${MONTH_NAMES[at!.month - 1]} ${at!.day}`}
                    </span>
                  </span>
                  <Link className="btn btn--small" href={`/meet/${r.id}#note`}>
                    Send a note
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">No birthdays in the next seven days.</p>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="heart">
        <div className="row-between">
          <p className="label" id="heart" style={{ margin: 0 }}>
            Hold in My Heart
          </p>
          <Link className="btn btn--small btn--quiet" href="/table/heart">
            Open the room
          </Link>
        </div>
        {heart.length ? (
          <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
            {heart.map((h) => (
              <li key={h.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                <p className="meta small" style={{ margin: 0 }}>
                  {h.authorLabel} · {timeAgo(h.createdAt, today, tz)} · {h.replyCount === 1 ? "1 reply" : `${h.replyCount} replies`}
                  {h.hidden ? " · hidden" : ""}
                </p>
                <p style={{ margin: "4px 0" }}>{clip(h.body, 220)}</p>
                <Link className="small" href={`/table/post/${h.id}`}>
                  Read and reply
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">No requests right now.</p>
        )}
      </section>

      {/* The twenty ------------------------------------------------------------------------ */}
      <section aria-labelledby="twenty" className="stack-sm">
        <h2 className="label" id="twenty">
          The twenty
        </h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Level</th>
                <th scope="col">Assessment</th>
                <th scope="col">Blueprint</th>
                <th scope="col">Get to Know Me</th>
                <th scope="col">Buddy</th>
                <th scope="col">Last visit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} style={r.status === "paused" || r.status === "alumna" ? { opacity: 0.6 } : undefined}>
                  <td>
                    <Link href={`/desk/women/${r.id}`}>
                      {r.first_name} {r.last_name}
                    </Link>
                    {r.status !== "active" && <div className="meta small">{statusLabel(r.status)}</div>}
                  </td>
                  <td>{levelLabel(r.level, true)}</td>
                  <td>
                    <span className={`status${r.assessed_at ? " status--done" : ""}`}>
                      {r.assessed_at ? `${formatMonthDay(r.assessed_at, tz)}${r.assessments > 1 ? ` (${r.assessments} times)` : ""}` : "Not yet"}
                    </span>
                  </td>
                  <td>
                    <span className={`status${r.bp_pdf ? " status--done" : ""}`}>
                      {r.bp_pdf ? (r.bp_uploaded_at ? `Uploaded ${formatMonthDay(r.bp_uploaded_at, tz)}` : "Uploaded") : "Not yet"}
                    </span>
                  </td>
                  <td>
                    <span className={`status${r.gtkm_filled >= GTKM_FIELDS - 2 ? " status--done" : r.gtkm_filled > 0 ? " status--part" : ""}`}>
                      {r.gtkm_filled >= GTKM_FIELDS - 2 ? "Done" : r.gtkm_filled > 0 ? `Started (${r.gtkm_filled} of ${GTKM_FIELDS})` : "Not yet"}
                    </span>
                  </td>
                  <td>{buddyOf(r.id) ?? <span className="meta">None yet</span>}</td>
                  <td>{r.last_seen_at ? timeAgo(r.last_seen_at, today, tz) : <span className="meta">Not yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="meta small">
          {current.length} in the Lounge
          {rows.length > current.length ? `, ${rows.length - current.length} paused or finished` : ""}.
        </p>
      </section>

      {/* Buddies and the Friday summary ------------------------------------------------------- */}
      <div className="grid grid-2">
        <section className="card" aria-labelledby="buddies">
          <p className="label" id="buddies">
            Becoming Buddies · {SEASON_NAMES[season - 1]}
          </p>
          {groups.size ? (
            <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: "0 0 14px" }}>
              {[...groups.entries()].map(([no, g]) => (
                <li key={no}>{g.map((x) => x.name).join(g.length === 3 ? ", " : " and ").replace(/, ([^,]+)$/, " and $1")}</li>
              ))}
            </ul>
          ) : (
            <p>No pairs yet for this season.</p>
          )}
          <DeskButton
            run={makeBuddyPairs.bind(null, season)}
            label={groups.size ? `Make new pairs for ${SEASON_NAMES[season - 1]}` : `Make pairs for ${SEASON_NAMES[season - 1]}`}
            confirmText={groups.size ? "This replaces this season's pairs. Make new ones?" : undefined}
            className="btn btn--primary"
          />
          <p className="small" style={{ marginTop: 10 }}>
            New pairs avoid anyone who has been paired before. With an odd number, one group is a trio.
          </p>
        </section>

        <section className="card" aria-labelledby="summary">
          <p className="label" id="summary">
            Friday summary · {formatMonthDay(new Date(`${friday}T12:00:00Z`), "UTC")}
          </p>
          <DeskForm action={saveSummaryNote} submit="Save my note">
            <input type="hidden" name="friday" value={friday} />
            <label className="field">
              <span>A note from you (optional)</span>
              <small>It goes at the top of this Friday&apos;s summary.</small>
              <textarea name="note" rows={3} maxLength={1500} defaultValue={summaryNote?.body ?? ""} />
            </label>
          </DeskForm>
          {summary && previewMember && (
            <details className="disclosure" style={{ marginTop: 14 }}>
              <summary className="btn btn--small">See {previewMember.first_name}&apos;s preview</summary>
              <form method="get" className="row" style={{ margin: "12px 0" }}>
                <label className="field" style={{ flex: 1 }}>
                  <span className="sr-only">Preview for</span>
                  <select name="preview" defaultValue={previewMember.id}>
                    {current.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.first_name} {r.last_name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn btn--small" type="submit">
                  Show
                </button>
              </form>
              <iframe
                title={`Friday summary preview for ${previewMember.first_name}`}
                srcDoc={summary.html}
                sandbox=""
                style={{ width: "100%", height: 560, border: "1px solid var(--line)", borderRadius: 12, background: "#fff" }}
              />
            </details>
          )}
        </section>
      </div>

      {/* Moderation -------------------------------------------------------------------------- */}
      <section className="card" aria-labelledby="mod">
        <p className="label" id="mod">
          Moderation
        </p>
        <p>You can pin, hide or remove any post or reply at the Table. Your tools sit beside each one. Hidden posts stay here so you can bring them back.</p>
        {hidden.length ? (
          <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {hidden.map((h) => (
              <li key={h.id} className="row-between">
                <span className="small">
                  {h.kind === "post" ? "Post" : "Reply"} from {h.first_name}: &ldquo;{clip(h.body, 90)}&rdquo;
                </span>
                <Link className="btn btn--small" href={`/table/post/${h.post_id}`}>
                  Open
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="meta small">Nothing is hidden.</p>
        )}
      </section>

      {/* Shared notes and scent ------------------------------------------------------------- */}
      <div className="grid grid-2">
        {leah && <section className="card" aria-labelledby="shared">
          <p className="label" id="shared">
            Notes shared with you
          </p>
          {sharedNotes.length ? (
            <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {sharedNotes.map((n) => (
                <li key={n.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                  <p className="meta small" style={{ margin: 0 }}>
                    {n.first_name} {n.last_name} · {MONTH_NAMES[n.month - 1]} · {formatMonthDay(n.updated_at, tz)}
                  </p>
                  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{n.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">When a woman shares a Blueprint note with you, it appears here.</p>
          )}
        </section>}

        <section className="card" aria-labelledby="scent">
          <p className="label" id="scent">
            Becoming Scent
          </p>
          {scentRows.length ? (
            <ul className="stack-sm" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {scentRows.map((r) => (
                <li key={r.id} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                  <p style={{ margin: 0, color: "var(--navy)", fontWeight: 500 }}>
                    {r.first_name} {r.last_name} <span className="meta small">{levelLabel(r.level, true)}</span>
                  </p>
                  {r.scent_preferences && <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{r.scent_preferences}</p>}
                  {r.delivery_address && (
                    <p className="small" style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>
                      {r.delivery_address}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">No answers yet.</p>
          )}
          {scentMissing.length > 0 && <p className="small">Still to answer: {scentMissing.map((r) => r.first_name).join(", ")}.</p>}
        </section>
      </div>

      {/* Members --------------------------------------------------------------------------- */}
      <section aria-labelledby="members" className="stack-sm">
        <h2 className="label" id="members">
          Members
        </h2>
        <div className="grid grid-2">
          <Disclosure title="Add a woman" hint="Enrollment adds her on its own. To add several people at once, or course clients, use People and invitations.">
            <DeskForm action={addMember} submit="Add her" clearOnSave>
              <MemberFields />
              <label className="check">
                <input type="checkbox" name="invite" defaultChecked /> Send her invitation now
              </label>
            </DeskForm>
          </Disclosure>
          <div className="card stack-sm">
            <p className="label">Everyone</p>
            {rows.map((r) => (
              <details key={r.id} className="disclosure" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                <summary className="row-between" style={{ minHeight: 44 }}>
                  <span>
                    {r.first_name} {r.last_name} <span className="meta small">· {levelLabel(r.level, true)} · {statusLabel(r.status)}</span>
                  </span>
                  <span className="small" aria-hidden="true">
                    Edit
                  </span>
                </summary>
                <div className="stack-sm" style={{ padding: "8px 0 12px" }}>
                  <DeskForm action={updateMember} submit="Save">
                    <input type="hidden" name="id" value={r.id} />
                    <MemberFields m={r} />
                    <label className="field">
                      <span>Status</span>
                      <select name="status" defaultValue={r.status}>
                        <option value="invited">Invited</option>
                        <option value="active">Active</option>
                        <option value="paused">Paused (can&apos;t sign in)</option>
                        <option value="alumna">Alumna (read only)</option>
                      </select>
                    </label>
                  </DeskForm>
                  {(r.status === "invited" || r.status === "active") && (
                    <DeskButton run={resendInvitation.bind(null, r.id)} label={r.status === "invited" ? "Resend her invitation" : "Email her a new password link"} />
                  )}
                  <p className="meta small" style={{ margin: 0 }}>
                    {r.invited_at ? `Invited ${formatMonthDay(r.invited_at, tz)}. ` : "Not invited yet. "}
                    {r.email}
                  </p>
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Library list ------------------------------------------------------------------------ */}
      <section aria-labelledby="lib" className="stack-sm">
        <h2 className="label" id="lib">
          The Library
        </h2>
        <div className="card stack-sm">
          {library.map((i) => (
            <details key={i.id} className="disclosure" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <summary className="row-between" style={{ minHeight: 44 }}>
                <span>
                  {i.title}{" "}
                  <span className="meta small">
                    · {LIBRARY_GROUPS.find((g) => g.key === i.group_key)?.label}
                    {i.levels.length < 3 ? ` · ${i.levels.map((l) => levelLabel(l, true)).join(", ")}` : ""}
                    {i.hidden ? " · hidden" : ""}
                    {!i.file_path && !i.link_url ? " · no file yet" : ""}
                  </span>
                </span>
                <span className="small" aria-hidden="true">
                  Edit
                </span>
              </summary>
              <div style={{ padding: "8px 0 12px" }}>
                <DeskForm action={saveLibraryItem} submit="Save">
                  <input type="hidden" name="id" value={i.id} />
                  <LibraryFields item={i} />
                </DeskForm>
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

function Disclosure({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <details className="card disclosure">
      <summary style={{ minHeight: 44 }}>
        <span className="card-title" style={{ fontSize: 24, display: "block" }}>
          {title}
        </span>
        <span className="small">{hint}</span>
      </summary>
      <div style={{ marginTop: 16 }}>{children}</div>
    </details>
  );
}

function MemberFields({ m }: { m?: Row }) {
  return (
    <>
      <div className="form-grid form-grid-2">
        <label className="field">
          <span>First name</span>
          <input type="text" name="first_name" required defaultValue={m?.first_name} autoComplete="off" />
        </label>
        <label className="field">
          <span>Last name</span>
          <input type="text" name="last_name" defaultValue={m?.last_name} autoComplete="off" />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" name="email" required defaultValue={m?.email} autoComplete="off" />
        </label>
        <label className="field">
          <span>Title</span>
          <small>Such as Dr. Shown on her own card.</small>
          <input type="text" name="honorific" maxLength={10} defaultValue={m?.honorific} />
        </label>
        <label className="field">
          <span>Level</span>
          <select name="level" defaultValue={m?.level ?? "becoming"}>
            {LEVELS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Payment plan</span>
          <select name="payment_plan" defaultValue={m?.payment_plan ?? "full"}>
            {PAYMENT_PLANS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}

function LibraryFields({ item }: { item?: LibraryItem }) {
  return (
    <>
      <label className="field">
        <span>Title</span>
        <input type="text" name="title" required maxLength={120} defaultValue={item?.title} />
      </label>
      <label className="field">
        <span>One line about it</span>
        <input type="text" name="description" maxLength={300} defaultValue={item?.description} />
      </label>
      <div className="form-grid form-grid-2">
        <label className="field">
          <span>{item?.file_path ? "Replace the PDF" : "PDF"}</span>
          <input type="file" name="file" accept="application/pdf" />
        </label>
        <label className="field">
          <span>Or a link</span>
          <input type="url" name="link_url" defaultValue={item?.link_url ?? ""} placeholder="https://" />
        </label>
        <label className="field">
          <span>Group</span>
          <select name="group_key" defaultValue={item?.group_key ?? "for_you"}>
            {LIBRARY_GROUPS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Cover</span>
          <select name="cover_tone" defaultValue={item?.cover_tone ?? "cream"}>
            <option value="cream">Cream</option>
            <option value="navy">Navy</option>
            <option value="blush">Blush</option>
            <option value="gold">Gold</option>
          </select>
        </label>
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label">Who sees it</legend>
        <div className="row" style={{ gap: 14 }}>
          {LEVELS.map((l) => (
            <label key={l.key} className="check">
              <input type="checkbox" name="levels" value={l.key} defaultChecked={item ? item.levels.includes(l.key) : true} /> {l.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label">A pick for these months</legend>
        <div className="row" style={{ gap: 10 }}>
          {MONTH_NAMES.map((name, i) => (
            <label key={name} className="check">
              <input type="checkbox" name="months" value={i + 1} defaultChecked={item?.featured_months.includes(i + 1)} /> {name.slice(0, 3)}
            </label>
          ))}
        </div>
      </fieldset>
      {item && (
        <label className="check">
          <input type="checkbox" name="hidden" defaultChecked={item.hidden} /> Hide it from the Library for now
        </label>
      )}
    </>
  );
}

function statusLabel(s: string) {
  return { invited: "Invited", active: "Active", paused: "Paused", alumna: "Alumna" }[s] ?? s;
}

function clip(s: string, n: number) {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n).replace(/\s+\S*$/, "")}…` : one;
}
