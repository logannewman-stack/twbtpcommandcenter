import type { Metadata } from "next";
import Link from "next/link";
import { resendInvitation } from "@/app/actions/desk";
import { createGroup, setCoachingAndGroups, updateGroup } from "@/app/actions/groups";
import { addTeammate, pauseTeammate, updateClient, welcomeToLounge } from "@/app/actions/people";
import { isLeah, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allGroups, groupIdsByPerson } from "@/lib/data/groups";
import { env } from "@/lib/env";
import { LEVELS, levelLabel } from "@/lib/program";
import { apartPairs, checkPeople, inviteState, nameKey, peopleRows, type InviteState } from "@/lib/setup/people-check";
import { suggestKeep } from "@/lib/setup/people-merge";
import { formatMonthDay, now, timeAgo } from "@/lib/time";
import { Icon } from "@/components/Icons";
import { DeskButton, DeskForm } from "../DeskForm";
import { CopyJoinLink, InviteForm } from "./PeopleForms";
import { WorthALook, type Holding, type WaitingScores } from "./WorthALook";

export const metadata: Metadata = { title: "People and invitations" };

type Person = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: "member" | "client";
  level: string;
  status: "invited" | "active" | "paused" | "alumna";
  invited_at: Date | null;
  last_seen_at: Date | null;
  has_password: boolean;
  coaching: boolean;
  courses: string[] | null;
};

const VIEWS = [
  { key: "", label: "Everyone" },
  { key: "clients", label: "Outside the Lounge" },
  { key: "coaching", label: "Coaching" },
  { key: "lounge", label: "Owners’ Lounge" },
  { key: "waiting", label: "Not in yet" },
] as const;

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ show?: string; course?: string }> }) {
  const me = await requireAdmin();
  const { show = "", course = "" } = await searchParams;
  const tz = me.time_zone;
  const courses = await sql<{ id: string; title: string; status: string }[]>`select id, title, status from courses order by sort, created_at`;
  const all = await sql<Person[]>`
    select m.id, m.first_name, m.last_name, m.email, m.role, m.level, m.status, m.invited_at, m.last_seen_at, m.coaching,
      exists (select 1 from member_passwords p where p.member_id = m.id) as has_password,
      (select array_agg(c.title order by c.sort, c.created_at) from courses c
        where exists (select 1 from course_grants g where g.course_id = c.id and g.member_id = m.id)
           or (m.role = 'member' and m.level = any(c.levels))) as courses
    from members m
    where m.role <> 'admin'
    order by m.created_at desc, m.first_name`;
  const joined = (p: Person) => p.has_password || (env.demo && p.status === "active");
  const view = VIEWS.some((v) => v.key === show) ? show : "";
  const shown = all.filter((p) =>
    view === "clients" ? p.role === "client" : view === "coaching" ? p.coaching : view === "lounge" ? p.role === "member" : view === "waiting" ? !joined(p) && p.status !== "paused" : true,
  );
  const counts = {
    "": all.length,
    clients: all.filter((p) => p.role === "client").length,
    coaching: all.filter((p) => p.coaching).length,
    lounge: all.filter((p) => p.role === "member").length,
    waiting: all.filter((p) => !joined(p) && p.status !== "paused").length,
  } as Record<string, number>;
  const emailReady = env.canSendEmail;
  const leah = isLeah(me);
  const team = await sql<{ id: string; first_name: string; last_name: string; email: string; team: boolean; status: string; last_seen_at: Date | null; has_password: boolean }[]>`
    select m.id, m.first_name, m.last_name, m.email, m.team, m.status, m.last_seen_at,
      exists (select 1 from member_passwords p where p.member_id = m.id) as has_password
    from members m where m.role = 'admin'
    order by m.team, m.status = 'paused', m.created_at`;
  const preselect = courses.some((c) => c.id === course) ? [course] : [];
  const groups = await allGroups({ archived: true });
  const openGroups = groups.filter((g) => !g.archived);
  const groupsOf = await groupIdsByPerson();
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  // Where each invitation stands, anyone in twice, and scores waiting for their owner.
  const rows = env.demo ? [] : await peopleRows(sql);
  const check = checkPeople(rows, env.demo ? new Set() : await apartPairs(sql));
  const stateOf = new Map<string, InviteState>(rows.map((r) => [r.id, inviteState(r)]));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const suggested = new Map(check.doubles.map((d) => [d.ids[0], suggestKeep(d.ids.map((id) => rowById.get(id)!))]));
  const doubleIds = check.doubles.flatMap((d) => d.ids);
  const holdings = new Map<string, Holding>(
    doubleIds.length
      ? (
          await sql<({ id: string } & Holding)[]>`
            select m.id,
              exists (select 1 from blueprints b where b.member_id = m.id and (b.pdf_path is not null or b.true_north is not null or b.word is not null)) as has_blueprint,
              (select count(*)::int from room_items r where r.member_id = m.id) as room_items,
              (select count(*)::int from course_grants g where g.member_id = m.id) as courses
            from members m where m.id = any(${doubleIds}::uuid[])`
        ).map((h) => [h.id, h])
      : [],
  );
  const withoutScores = rows.filter((r) => r.role === "member" && r.status !== "paused" && !r.has_scores);
  const waiting = withoutScores.length
    ? await sql<{ email: string; taken_at: Date }[]>`
        select lower(a.email) as email, max(a.taken_at) as taken_at
        from assessments a
        where a.member_id is null and a.taken_at > now() - interval '120 days'
        group by lower(a.email) order by max(a.taken_at) desc limit 30`
    : [];
  // A result whose email holds her first and last name is very likely hers.
  const waitingScores: WaitingScores[] = waiting.map((w) => {
    const box = nameKey(w.email.split("@")[0]);
    const hers = withoutScores.filter((p) => {
      const last = nameKey(p.last_name);
      return last.length >= 4 && box.includes(last) && box.includes(nameKey(p.first_name).slice(0, 1));
    });
    return { ...w, suggest: hers.length === 1 ? hers[0].id : null };
  });

  return (
    <div className="stack">
      <header className="page-head">
        <Link href="/desk" className="back-link">
          <Icon name="arrow" className="flip" /> Leah&apos;s Desk
        </Link>
        <p className="label" style={{ marginTop: 6 }}>
          People and invitations
        </p>
        <h1 className="page-title">Who&apos;s coming in.</h1>
        <p className="page-lede">
          Invite Owners&rsquo; Lounge women, course clients, and the people you coach one on one or in a group. Each invitation carries their username (their email) and a private link to
          choose a password. After that they sign in with both, anytime.
        </p>
      </header>

      {!emailReady && (
        <p className="notice" role="status">
          Email isn&apos;t connected yet, so invitations can&apos;t go out on their own. Use <strong>Copy join link</strong> next to anyone below
          and send it yourself, by text or from your own email.
        </p>
      )}

      <WorthALook
        people={rows}
        states={stateOf}
        doubles={check.doubles}
        suggested={suggested}
        holdings={holdings}
        waitingScores={waitingScores}
        withoutScores={withoutScores}
        tz={tz}
      />

      <section className="card stack-sm" aria-labelledby="invite">
        <p className="label" id="invite">
          Invite people
        </p>
        <InviteForm
          courses={courses}
          preselect={preselect}
          levels={LEVELS.map((l) => ({ key: l.key, label: l.label }))}
          groups={openGroups.map((g) => ({ id: g.id, name: g.name }))}
        />
      </section>

      <section className="stack-sm" aria-labelledby="everyone">
        <div className="row-between">
          <h2 className="section-title" id="everyone">
            Everyone
          </h2>
          <nav className="pills" aria-label="Show">
            {VIEWS.map((v) => (
              <Link key={v.key} className="pill" href={v.key ? `/desk/people?show=${v.key}` : "/desk/people"} aria-current={view === v.key ? "page" : undefined}>
                {v.label} <span className="n">{counts[v.key]}</span>
              </Link>
            ))}
          </nav>
        </div>

        {shown.length === 0 ? (
          <p className="card card--plain" style={{ margin: 0 }}>
            {view === "waiting"
              ? "Everyone you've invited has come in."
              : view === "coaching"
                ? "No one has coaching turned on yet. Open Coaching and groups under anyone's name to turn it on."
                : "Nobody here yet. Invite your first people above."}
          </p>
        ) : (
          <ul className="people-list">
            {shown.map((p) => {
              const name = `${p.first_name} ${p.last_name}`.trim();
              const isJoined = joined(p);
              const inv = stateOf.get(p.id);
              const trouble = !isJoined && p.status !== "paused" && (inv === "not_reached" || inv === "send_failed");
              const state =
                p.status === "paused"
                  ? "Paused"
                  : isJoined
                    ? p.last_seen_at
                      ? `Joined · seen ${timeAgo(p.last_seen_at, now(), tz)}`
                      : "Joined"
                    : inv === "not_reached"
                      ? "Invitation came back · check her email"
                      : inv === "send_failed"
                        ? "Invitation didn't send"
                        : p.invited_at
                          ? `Invited ${formatMonthDay(p.invited_at, tz)}${inv === "delivered" ? " · delivered" : ""} · hasn't come in yet`
                          : "Not invited yet";
              return (
                <li key={p.id} className="card people-row">
                  <div className="people-main">
                    <span className="people-who">
                      <strong>{name}</strong>
                      <span className="small">{p.email}</span>
                    </span>
                    <span className="row" style={{ gap: 6 }}>
                      <span className={`tag ${p.role === "client" ? "tag--gold" : "tag--navy"}`}>
                        {p.role === "client" ? (p.coaching ? "Coaching client" : "Course client") : levelLabel(p.level, true)}
                      </span>
                      {p.role === "member" && p.coaching && <span className="tag tag--gold">Coaching</span>}
                      <span className={`tag ${isJoined && p.status !== "paused" ? "tag--live" : trouble ? "tag--warn" : ""}`}>{state}</span>
                    </span>
                    <span className="small people-courses">
                      {p.courses?.length ? (
                        <>
                          <Icon name="course" /> {p.courses.join(", ")}
                        </>
                      ) : p.role === "client" && !p.coaching && !groupsOf.get(p.id)?.length ? (
                        "No courses yet"
                      ) : null}
                    </span>
                    {(groupsOf.get(p.id)?.length ?? 0) > 0 && (
                      <span className="small people-groups">
                        {groupsOf.get(p.id)!.map((g) => (
                          <Link key={g} href={`/groups/${g}`}>
                            <Icon name="people" /> {groupName.get(g)}
                          </Link>
                        ))}
                      </span>
                    )}
                  </div>
                  <div className="people-actions">
                    {p.status !== "paused" && (
                      <>
                        <DeskButton
                          run={resendInvitation.bind(null, p.id)}
                          label={isJoined ? "Email a new password link" : p.invited_at ? "Resend invitation" : "Send invitation"}
                          className="btn btn--small"
                        />
                        <CopyJoinLink memberId={p.id} name={p.first_name} />
                      </>
                    )}
                    {leah && p.coaching && p.status !== "paused" && (
                      <span className="small people-links">
                        <Link href={`/private/${p.id}`}>Private line</Link>
                      </span>
                    )}
                    {p.role === "member" && (
                      <span className="small people-links">
                        <Link href={`/desk/women/${p.id}`}>Her year</Link> · <Link href="/desk#members">Edit on Leah&apos;s Desk</Link>
                      </span>
                    )}
                  </div>
                  <details className="people-edit">
                    <summary className="small">Coaching and groups</summary>
                    <div style={{ paddingTop: 12 }}>
                      <DeskForm action={setCoachingAndGroups} submit="Save">
                        <input type="hidden" name="id" value={p.id} />
                        <label className="check">
                          <input type="checkbox" name="coaching" defaultChecked={p.coaching} />
                          <span>One on one coaching: {p.first_name} has a private line with you</span>
                        </label>
                        {openGroups.length > 0 ? (
                          <fieldset className="tone-choice">
                            <legend className="field-label">Groups</legend>
                            {openGroups.map((g) => (
                              <label key={g.id} className="check" style={{ padding: "4px 0" }}>
                                <input type="checkbox" name="group_ids" value={g.id} defaultChecked={groupsOf.get(p.id)?.includes(g.id)} />
                                <span>{g.name}</span>
                              </label>
                            ))}
                          </fieldset>
                        ) : (
                          <p className="small" style={{ margin: 0 }}>
                            No groups yet. Start one under Groups below.
                          </p>
                        )}
                      </DeskForm>
                    </div>
                  </details>
                  {p.role === "client" && (
                    <details className="people-edit">
                      <summary className="small">Edit, pause, or move into the Lounge</summary>
                      <div className="grid grid-2" style={{ paddingTop: 12 }}>
                        <DeskForm action={updateClient} submit="Save">
                          <input type="hidden" name="id" value={p.id} />
                          <div className="grid grid-2">
                            <label className="field">
                              <span>First name</span>
                              <input type="text" name="first_name" defaultValue={p.first_name} required maxLength={60} />
                            </label>
                            <label className="field">
                              <span>Last name</span>
                              <input type="text" name="last_name" defaultValue={p.last_name} maxLength={60} />
                            </label>
                          </div>
                          <label className="field">
                            <span>Email (their username)</span>
                            <input type="email" name="email" defaultValue={p.email} required />
                          </label>
                          <label className="check">
                            <input type="checkbox" name="paused" defaultChecked={p.status === "paused"} />
                            <span>Paused: they can&apos;t sign in</span>
                          </label>
                        </DeskForm>
                        <DeskForm action={welcomeToLounge} submit="Move into the Lounge" confirmText={`Move ${p.first_name} into the Owners' Lounge?`}>
                          <input type="hidden" name="id" value={p.id} />
                          <p className="small" style={{ margin: 0 }}>
                            Enrolled in the year? Move {p.first_name} into the Owners&rsquo; Lounge. Their courses and progress stay.
                          </p>
                          <label className="field">
                            <span>Level</span>
                            <select name="level" defaultValue="becoming">
                              {LEVELS.map((l) => (
                                <option key={l.key} value={l.key}>
                                  {l.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </DeskForm>
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card stack-sm" aria-labelledby="groups-title" id="groups">
        <p className="label" id="groups-title">
          Your groups
        </p>
        <p className="small" style={{ margin: 0 }}>
          A small circle you run, like a mastermind or a cohort, with its own table. Only the people in a group, you and your team can read
          it. Put people in a group as you invite them, or from Coaching and groups under their name.
        </p>
        {groups.length > 0 ? (
          <ul className="group-list">
            {groups.map((g) => (
              <li key={g.id} className="group-row">
                <span className="people-who">
                  <strong>{g.name}</strong>
                  <span className="small">
                    {g.people === 1 ? "1 person" : `${g.people} people`}
                    {g.archived ? " · closed" : ""}
                  </span>
                </span>
                <span className="people-actions">
                  <Link href={`/groups/${g.id}`} className="btn btn--small">
                    Open its table
                  </Link>
                </span>
                <details className="people-edit" style={{ flexBasis: "100%" }}>
                  <summary className="small">Rename or close {g.name}</summary>
                  <div style={{ paddingTop: 12 }}>
                    <DeskForm action={updateGroup} submit="Save">
                      <input type="hidden" name="id" value={g.id} />
                      <label className="field">
                        <span>Name</span>
                        <input type="text" name="name" defaultValue={g.name} required maxLength={80} />
                      </label>
                      <label className="field">
                        <span>A line about it (optional)</span>
                        <textarea name="about" rows={2} maxLength={400} defaultValue={g.about} />
                      </label>
                      <label className="check">
                        <input type="checkbox" name="archived" defaultChecked={g.archived} />
                        <span>Closed: its people no longer see it</span>
                      </label>
                    </DeskForm>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small" style={{ margin: 0 }}>
            No groups yet.
          </p>
        )}
        <details className="people-edit">
          <summary className="small">Start a group</summary>
          <div style={{ paddingTop: 12 }}>
            <DeskForm action={createGroup} submit="Start the group" clearOnSave>
              <label className="field">
                <span>Name</span>
                <input type="text" name="name" required maxLength={80} placeholder="Spring Mastermind" />
              </label>
              <label className="field">
                <span>A line about it (optional)</span>
                <small>Shown at the top of the group&apos;s table.</small>
                <textarea name="about" rows={2} maxLength={400} />
              </label>
            </DeskForm>
          </div>
        </details>
      </section>

      <section className="card stack-sm" aria-labelledby="team">
        <p className="label" id="team">
          {leah ? "Your team" : "Leah\u2019s team"}
        </p>
        <p className="small" style={{ margin: 0 }}>
          {leah
            ? "Your team sees Leah's Desk, Courses, and People and invitations, so they can help with uploads, invitations and the Library. The private lines, notes shared with you, and the names on posts made without a name stay yours alone."
            : "Leah's team sees Leah's Desk, Courses, and People and invitations, to help with uploads, invitations and the Library. The private lines, notes shared with Leah, and the names on posts made without a name stay hers alone."}
        </p>
        <ul className="team-list">
          {team.map((t) => {
            const name = `${t.first_name} ${t.last_name}`.trim();
            const state =
              t.status === "paused"
                ? "Off the team"
                : t.has_password || (env.demo && t.status === "active")
                  ? t.last_seen_at
                    ? `Seen ${timeAgo(t.last_seen_at, now(), tz)}`
                    : "Joined"
                  : "Invited, not in yet";
            return (
              <li key={t.id} className="team-row">
                <span className="people-who">
                  <strong>
                    {name}
                    {t.id === me.id ? " (you)" : ""}
                  </strong>
                  <span className="small">{t.email}</span>
                </span>
                <span className="row" style={{ gap: 6 }}>
                  <span className={`tag ${t.team ? "" : "tag--navy"}`}>{t.team ? "Team" : "Sees everything"}</span>
                  <span className="tag">{state}</span>
                </span>
                {leah && t.team && t.status !== "paused" && (
                  <span className="people-actions">
                    <CopyJoinLink memberId={t.id} name={t.first_name} />
                    <DeskButton run={pauseTeammate.bind(null, t.id)} label="Take off the team" confirmText={`Take ${t.first_name} off your team? They won't be able to sign in.`} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {leah && (
          <details className="people-edit">
            <summary className="small">Add someone to your team</summary>
            <div style={{ paddingTop: 12 }}>
              <DeskForm action={addTeammate} submit="Add to my team" clearOnSave>
                <div className="grid grid-2">
                  <label className="field">
                    <span>First name</span>
                    <input type="text" name="first_name" required maxLength={60} />
                  </label>
                  <label className="field">
                    <span>Last name</span>
                    <input type="text" name="last_name" maxLength={60} />
                  </label>
                </div>
                <label className="field">
                  <span>Email (their username)</span>
                  <input type="email" name="email" required />
                </label>
                <label className="check">
                  <input type="checkbox" name="send" defaultChecked />
                  <span>Email their invitation now</span>
                </label>
              </DeskForm>
            </div>
          </details>
        )}
      </section>
    </div>
  );
}
