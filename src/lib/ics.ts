// Calendar feeds (.ics subscriptions). Pure functions, no database, so they are easy to test.
// Each event has a stable UID, so when Leah changes a date the event moves instead of duplicating.

import { MONTH_NAMES, PROGRAM_NAME, PROGRAM_YEAR, WORKSHOP } from "./program";

export type FeedMonth = {
  month: number;
  theme: string;
  theme_title: string;
  one_line: string;
  session_at: Date;
  session_minutes: number;
  join_link: string | null;
  blueprint_pages: { title: string; page: number }[];
  book: string | null;
  book_author: string | null;
  bonus_book: string | null;
  updated_at: Date;
};

type IcsEvent = {
  uid: string;
  summary: string;
  description: string;
  url?: string;
  location?: string;
  sequence: number;
  lastModified: Date;
  start: Date | string; // Date for a timed event, "YYYY-MM-DD" for all day
  end: Date | string;
  alarms?: { trigger: string; text: string }[];
};

const DOMAIN = "thewomanbehindthepractice.com";
const SEQUENCE_EPOCH = Date.UTC(2026, 0, 1);

function sequenceFor(updated: Date): number {
  return Math.max(0, Math.floor((updated.getTime() - SEQUENCE_EPOCH) / 60_000));
}

export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Fold a content line at 75 octets, as RFC 5545 asks, without splitting a character. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > limit) {
      out.push(current);
      current = ch;
      bytes = n;
      limit = 74; // continuation lines start with a space
    } else {
      current += ch;
      bytes += n;
    }
  }
  out.push(current);
  return out.join("\r\n ");
}

function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function dateValue(iso: string): string {
  return iso.replace(/-/g, "");
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function renderEvent(e: IcsEvent, stamp: Date): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${utcStamp(stamp)}`,
    `LAST-MODIFIED:${utcStamp(e.lastModified)}`,
    `SEQUENCE:${e.sequence}`,
  ];
  if (typeof e.start === "string") {
    lines.push(`DTSTART;VALUE=DATE:${dateValue(e.start)}`, `DTEND;VALUE=DATE:${dateValue(e.end as string)}`, "TRANSP:TRANSPARENT");
  } else {
    lines.push(`DTSTART:${utcStamp(e.start)}`, `DTEND:${utcStamp(e.end as Date)}`);
  }
  lines.push(`SUMMARY:${escapeText(e.summary)}`, `DESCRIPTION:${escapeText(e.description)}`);
  if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  for (const a of e.alarms ?? []) {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(a.text)}`, `TRIGGER:${a.trigger}`, "END:VALARM");
  }
  lines.push("END:VEVENT");
  return lines;
}

function renderCalendar(name: string, description: string, events: IcsEvent[], stamp: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Leah Roling Coaching//The Owners Lounge//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    `X-WR-CALDESC:${escapeText(description)}`,
    "X-WR-TIMEZONE:America/Chicago",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    ...events.flatMap((e) => renderEvent(e, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

function monthIso(month: number, day: number): string {
  return `${PROGRAM_YEAR}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function lastFridayOf(year: number, month: number): string {
  const last = new Date(Date.UTC(year, month, 0)); // last day of month
  const back = (last.getUTCDay() - 5 + 7) % 7;
  last.setUTCDate(last.getUTCDate() - back);
  return last.toISOString().slice(0, 10);
}

export function firstMondayOf(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 1));
  const ahead = (8 - d.getUTCDay()) % 7;
  d.setUTCDate(d.getUTCDate() + ahead);
  return d.toISOString().slice(0, 10);
}

export function sessionTitle(m: Pick<FeedMonth, "month" | "theme">): string {
  const monthName = MONTH_NAMES[m.month - 1];
  return m.theme === PROGRAM_NAME ? `${PROGRAM_NAME}: ${monthName}` : `${PROGRAM_NAME}: ${monthName}, ${m.theme}`;
}

/** Her main feed: twelve sessions, monthly themes, the workshop and the quarterly check ins. */
export function buildMainFeed(months: FeedMonth[], opts: { loungeUrl: string; stamp?: Date; assessmentUrl: string; workshopUpdated?: Date }): string {
  const stamp = opts.stamp ?? new Date();
  const events: IcsEvent[] = [];
  const lounge = opts.loungeUrl;

  for (const m of [...months].sort((a, b) => a.month - b.month)) {
    const mm = String(m.month).padStart(2, "0");
    const monthName = MONTH_NAMES[m.month - 1];
    const seq = sequenceFor(m.updated_at);
    const pages = m.blueprint_pages.map((p) => p.title).join(", ");
    const end = new Date(m.session_at.getTime() + m.session_minutes * 60_000);

    events.push({
      uid: `session-${PROGRAM_YEAR}-${mm}@${DOMAIN}`,
      summary: sessionTitle(m),
      description: [
        m.theme_title,
        "",
        m.join_link ? `Join the session: ${m.join_link}` : "The join link will be here before we gather.",
        pages ? `This month's Blueprint pages: ${pages}` : "",
        "",
        `The Owners' Lounge: ${lounge}`,
      ]
        .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
        .join("\n"),
      url: m.join_link ?? lounge,
      location: m.join_link ?? "Online",
      sequence: seq,
      lastModified: m.updated_at,
      start: m.session_at,
      end,
      alarms: [
        { trigger: "-P1D", text: `Tomorrow: ${sessionTitle(m)}` },
        { trigger: "-PT15M", text: `Starting soon: ${sessionTitle(m)}` },
      ],
    });

    const first = monthIso(m.month, 1);
    events.push({
      uid: `theme-${PROGRAM_YEAR}-${mm}@${DOMAIN}`,
      summary: m.theme === PROGRAM_NAME ? `${monthName} theme: ${PROGRAM_NAME}` : `${monthName} theme: ${m.theme}`,
      description: [m.one_line, "", `My Blueprint: ${lounge}/blueprint`].join("\n"),
      url: `${lounge}/blueprint`,
      sequence: seq,
      lastModified: m.updated_at,
      start: first,
      end: addDays(first, 1),
    });

    if (m.month === 4 || m.month === 7 || m.month === 10) {
      const day = firstMondayOf(PROGRAM_YEAR, m.month);
      events.push({
        uid: `checkin-${PROGRAM_YEAR}-${mm}@${DOMAIN}`,
        summary: "Capacity check in",
        description: [
          "If you'd like, retake your Capacity Assessment and see this year's scores side by side.",
          "",
          `Retake it here: ${opts.assessmentUrl}`,
        ].join("\n"),
        url: opts.assessmentUrl,
        sequence: 0,
        lastModified: m.updated_at,
        start: day,
        end: addDays(day, 1),
      });
    }
  }

  events.push({
    uid: `workshop-${PROGRAM_YEAR}@${DOMAIN}`,
    summary: WORKSHOP.title,
    description: [
      "Our full day together, in person.",
      `Where: ${WORKSHOP.place}`,
      "",
      "Travel notes, roommates and plans live in the Pier Sixty-Six room at the Table:",
      `${lounge}/table/pier`,
    ].join("\n"),
    url: `${lounge}/table/pier`,
    location: WORKSHOP.place,
    sequence: 0,
    lastModified: opts.workshopUpdated ?? new Date(SEQUENCE_EPOCH),
    start: WORKSHOP.date,
    end: addDays(WORKSHOP.date, 1),
  });

  return renderCalendar(
    `${PROGRAM_NAME} ${PROGRAM_YEAR}`,
    "Your sessions, monthly themes and gatherings from The Owners' Lounge.",
    events,
    stamp,
  );
}

/** The Book Club feed. Empty unless she has said "Count me in". */
export function buildBookClubFeed(months: FeedMonth[], opts: { loungeUrl: string; optedIn: boolean; stamp?: Date }): string {
  const stamp = opts.stamp ?? new Date();
  const events: IcsEvent[] = [];
  if (opts.optedIn) {
    for (const m of [...months].sort((a, b) => a.month - b.month)) {
      if (!m.book) continue;
      const mm = String(m.month).padStart(2, "0");
      const seq = sequenceFor(m.updated_at);
      const first = monthIso(m.month, 1);
      events.push({
        uid: `bookclub-${PROGRAM_YEAR}-${mm}@${DOMAIN}`,
        summary: `Book Club: ${m.book}`,
        description: [
          m.book_author ? `${m.book} by ${m.book_author}` : m.book,
          m.bonus_book ? `Bonus read if you want more: ${m.bonus_book}` : "",
          "",
          "One book, one action. The companion guide and workbook pages are in the Library:",
          `${opts.loungeUrl}/book-club`,
        ]
          .filter((l, i) => !(l === "" && i === 1))
          .join("\n"),
        url: `${opts.loungeUrl}/book-club`,
        sequence: seq,
        lastModified: m.updated_at,
        start: first,
        end: addDays(first, 1),
      });
      const fri = lastFridayOf(PROGRAM_YEAR, m.month);
      events.push({
        uid: `bookclub-checkin-${PROGRAM_YEAR}-${mm}@${DOMAIN}`,
        summary: "Book Club: did you share your one action?",
        description: ["Saying it out loud is what makes it stick.", "", `The action board: ${opts.loungeUrl}/book-club`].join("\n"),
        url: `${opts.loungeUrl}/book-club`,
        sequence: seq,
        lastModified: m.updated_at,
        start: fri,
        end: addDays(fri, 1),
      });
    }
  }
  return renderCalendar(
    `Becoming Book Club ${PROGRAM_YEAR}`,
    "One book, one action. From The Owners' Lounge.",
    events,
    stamp,
  );
}

/** Links that open the subscribe screen in each calendar app. */
export function subscribeLinks(feedUrl: string, name: string) {
  const webcal = feedUrl.replace(/^https?:\/\//, "webcal://");
  return {
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
    apple: webcal,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(feedUrl)}&name=${encodeURIComponent(name)}`,
    office365: `https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(feedUrl)}&name=${encodeURIComponent(name)}`,
    raw: feedUrl,
  };
}
