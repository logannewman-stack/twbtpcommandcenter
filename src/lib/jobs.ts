import "server-only";
import { sql } from "./db";
import { joinLinkFor } from "./data/program-data";
import { buildFridaySummary, fridayOf, isSummaryTime } from "./data/summary";
import { sendEmail, wantsEmail } from "./email/send";
import { fridaySummaryEmail, sessionReminderEmail } from "./email/templates";
import { notifyAllPendingReplies } from "./notify";
import { MONTH_NAMES, PROGRAM_YEAR } from "./program";
import { formatDayLong, formatTimeRange, isoDate, zonedParts } from "./time";
import type { MonthRow } from "./types";

// Jobs run by the hourly cron. Each email has a dedupe key, so running a job twice never sends twice.

type Recipient = { id: string; first_name: string; email: string; level: string; role: string; time_zone: string };

async function recipients(): Promise<Recipient[]> {
  return sql<Recipient[]>`
    select id, first_name, email, level, role, time_zone from members
    where role = 'member' and status in ('active', 'invited')`;
}

/** Fridays from 6 a.m. her time, during the program year. */
export async function runFridaySummaries(at: Date): Promise<number> {
  let sent = 0;
  for (const m of await recipients()) {
    if (!isSummaryTime(at, m.time_zone)) continue;
    if (zonedParts(at, m.time_zone).year !== PROGRAM_YEAR) continue;
    if (!(await wantsEmail(m.id, "friday_summary", at))) continue;
    const data = await buildFridaySummary(m, at);
    const ok = await sendEmail({
      to: m.email,
      memberId: m.id,
      kind: "friday_summary",
      dedupeKey: `friday:${fridayOf(at, m.time_zone)}:${m.id}`,
      ...fridaySummaryEmail(data),
    });
    if (ok) sent++;
  }
  return sent;
}

/** The day before each session, from 9 a.m. her time. Sends during a quiet week too. */
export async function runSessionReminders(at: Date): Promise<number> {
  const months = await sql<MonthRow[]>`select * from months where session_at > ${at} and session_at < ${new Date(at.getTime() + 2 * 86_400_000)}`;
  if (!months.length) return 0;
  let sent = 0;
  for (const m of await recipients()) {
    const p = zonedParts(at, m.time_zone);
    if (p.hour < 9) continue;
    const tomorrow = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
    const tomorrowIso = tomorrow.toISOString().slice(0, 10);
    for (const month of months) {
      const s = zonedParts(month.session_at, m.time_zone);
      if (isoDate(s.year, s.month, s.day) !== tomorrowIso) continue;
      if (!(await wantsEmail(m.id, "session_reminder", at))) continue;
      const ok = await sendEmail({
        to: m.email,
        memberId: m.id,
        kind: "session_reminder",
        dedupeKey: `reminder:${month.month}:${month.session_at.toISOString()}:${m.id}`,
        ...sessionReminderEmail({
          firstName: m.first_name,
          monthName: MONTH_NAMES[month.month - 1],
          theme: month.theme,
          themeTitle: month.theme_title,
          dayText: formatDayLong(month.session_at, m.time_zone),
          timeText: formatTimeRange(month.session_at, month.session_minutes, m.time_zone),
          joinLink: await joinLinkFor(month),
        }),
      });
      if (ok) sent++;
    }
  }
  return sent;
}

export async function runReplyAlerts(): Promise<number> {
  return notifyAllPendingReplies();
}
