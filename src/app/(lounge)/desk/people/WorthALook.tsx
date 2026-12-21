import { attachScores, keepOne, twoDifferentWomen } from "@/app/actions/people";
import type { Double, InviteState, PersonRow } from "@/lib/setup/people-check";
import { formatMonthDay } from "@/lib/time";
import { DeskButton, DeskForm } from "../DeskForm";

export type Holding = { has_blueprint: boolean; room_items: number; courses: number };
export type WaitingScores = { email: string; taken_at: Date; suggest: string | null };

const STATE_WORDS: Record<InviteState, string> = {
  came_in: "has come in",
  delivered: "invited, and the email reached her inbox",
  on_its_way: "invited",
  link_by_hand: "given a link by hand",
  not_invited: "not invited yet",
  not_reached: "her invitation bounced",
  send_failed: "her invitation didn't send",
};

const fullName = (p: PersonRow) => `${p.first_name} ${p.last_name}`.trim();

/**
 * The few things on this page that need Leah's eye: an invitation that didn't reach an inbox, a
 * woman who is in twice, and scores that came in under an email nobody here uses.
 */
export function WorthALook({
  people,
  states,
  doubles,
  suggested,
  holdings,
  waitingScores,
  withoutScores,
  tz,
}: {
  people: PersonRow[];
  states: Map<string, InviteState>;
  doubles: Double[];
  /** For each double (by its first id): which record to keep, and whether the choice makes itself. */
  suggested: Map<string, { keepId: string; sure: boolean }>;
  holdings: Map<string, Holding>;
  waitingScores: WaitingScores[];
  withoutScores: PersonRow[];
  tz: string;
}) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const notReached = people.filter((p) => p.status !== "paused" && (states.get(p.id) === "not_reached" || states.get(p.id) === "send_failed"));
  const hers = waitingScores.filter((w) => w.suggest);
  if (!notReached.length && !doubles.length && !(waitingScores.length && withoutScores.length)) return null;

  const holds = (p: PersonRow) => {
    const h = holdings.get(p.id);
    const bits: string[] = [];
    if (p.has_scores) bits.push("her scores");
    if (h?.has_blueprint) bits.push("her Blueprint");
    if (h?.courses) bits.push(h.courses === 1 ? "1 course" : `${h.courses} courses`);
    if (h?.room_items) bits.push("things in her room");
    return bits.length ? `Holds ${bits.join(", ").replace(/, ([^,]*)$/, " and $1")}` : "Holds nothing yet";
  };

  return (
    <section className="card look-card stack-sm" aria-labelledby="look">
      <p className="label" id="look">
        Worth a look
      </p>

      {notReached.map((p) => (
        <div key={p.id} className="look-item" data-look="not-reached">
          <p style={{ margin: 0 }}>
            <strong>{fullName(p)}</strong>{" "}
            {states.get(p.id) === "not_reached"
              ? `hasn't received her invitation: the email to ${p.email} came back.`
              : `hasn't received her invitation: the email to ${p.email} didn't send.`}
          </p>
          <p className="small" style={{ margin: 0 }}>
            Check her email for a typo and correct it under her name below, then press Resend invitation. Or use Copy join link and send it yourself.
          </p>
        </div>
      ))}

      {doubles.map((d) => {
        const pair = d.ids.map((id) => byId.get(id)).filter((p): p is PersonRow => Boolean(p));
        if (pair.length < 2) return null;
        const pick = suggested.get(d.ids[0]);
        return (
          <div key={d.ids.join(" ")} className="look-item" data-look="double">
            <p style={{ margin: 0 }}>
              <strong>{fullName(pair[0])}</strong> looks to be in twice, under two emails.
            </p>
            <ul className="double-rows">
              {pair.map((p) => {
                const others = pair.filter((o) => o.id !== p.id);
                const cameInElsewhere = !p.has_password && others.some((o) => o.has_password);
                return (
                  <li key={p.id} className="double-row">
                    <span className="people-who">
                      <strong>{fullName(p)}</strong>
                      <span className="small">{p.email}</span>
                      <span className="small">
                        {p.role === "member" ? "Owners’ Lounge" : "Outside the Lounge"} · added {formatMonthDay(p.created_at, tz)} · {STATE_WORDS[states.get(p.id) ?? "not_invited"]}
                      </span>
                      <span className="small">{holds(p)}</span>
                    </span>
                    <DeskButton
                      run={keepOne.bind(
                        null,
                        p.id,
                        others.map((o) => o.id),
                      )}
                      label={pick?.keepId === p.id ? "Keep this one (suggested)" : "Keep this one"}
                      className={pick?.keepId === p.id ? "btn btn--small btn--primary" : "btn btn--small"}
                      confirmText={
                        cameInElsewhere
                          ? `She has come in with her other record. Keep this one anyway? She would sign in with ${p.email} from now on, with the password she already chose. Everything from her other record comes over, and that record is removed.`
                          : `Keep ${fullName(p)} (${p.email})? Everything from her other record comes over to this one, and the other record is removed. She signs in with ${p.email}.`
                      }
                    />
                  </li>
                );
              })}
            </ul>
            <p className="small" style={{ margin: 0 }}>
              Keeping one brings everything from the other into it (her scores, Blueprint, courses, groups and her room), then removes the other. Nothing she has is lost.
              {pick?.sure ? " The suggested one is the record she comes in with." : ""}
            </p>
            <DeskButton run={twoDifferentWomen.bind(null, d.ids)} label="They're two different women" className="btn btn--small btn--quiet" />
          </div>
        );
      })}

      {waitingScores.length > 0 && withoutScores.length > 0 && (
        <details className="people-edit look-item" data-look="scores" open={hers.length > 0}>
          <summary className="small">
            {hers.length
              ? `${hers.length === 1 ? "One woman's scores look" : `${hers.length} women's scores look`} to have come in under another email`
              : `Someone without scores yet? Her results may be here (${waitingScores.length})`}
          </summary>
          <div className="stack-sm" style={{ paddingTop: 12 }}>
            <p className="small" style={{ margin: 0 }}>
              These Capacity Assessment results came in under an email that isn&apos;t anyone&apos;s username. If one is hers, choose her name and her scores go to her record.
            </p>
            {[...hers, ...waitingScores.filter((w) => !w.suggest)].map((w) => (
              <DeskForm key={w.email} action={attachScores} submit="These are hers" className="look-scores">
                <input type="hidden" name="email" value={w.email} />
                <label className="field" style={{ margin: 0 }}>
                  <span>
                    {w.email} · taken {formatMonthDay(w.taken_at, tz)}
                  </span>
                  <select name="member_id" defaultValue={w.suggest ?? ""} required>
                    <option value="">Whose are these?</option>
                    {withoutScores.map((p) => (
                      <option key={p.id} value={p.id}>
                        {fullName(p)} ({p.email})
                      </option>
                    ))}
                  </select>
                </label>
              </DeskForm>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
