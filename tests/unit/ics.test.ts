import { describe, expect, it } from "vitest";
import { buildBookClubFeed, buildMainFeed, foldLine, type FeedMonth } from "@/lib/ics";
import { PROGRAM_MONTHS } from "@/lib/program";
import { zonedToUtc } from "@/lib/time";

const updated = new Date("2026-12-01T00:00:00Z");
const months: FeedMonth[] = PROGRAM_MONTHS.map((m) => ({
  month: m.month,
  theme: m.theme,
  theme_title: m.themeTitle,
  one_line: m.oneLine,
  session_at: zonedToUtc(2027, m.month, m.sessionDay, 12, 0, "America/Chicago"),
  session_minutes: 90,
  join_link: "https://zoom.us/j/123",
  blueprint_pages: m.blueprintPages,
  book: m.book,
  book_author: m.bookAuthor,
  bonus_book: m.bonusBook,
  updated_at: updated,
}));
const opts = { loungeUrl: "https://example.com/lounge", assessmentUrl: "https://example.com/assessment", stamp: new Date("2026-12-03T00:00:00Z") };

function events(ics: string) {
  return ics.split("BEGIN:VEVENT").slice(1).map((e) => e.split("END:VEVENT")[0]);
}
function unfold(ics: string) {
  return ics.replace(/\r\n /g, "");
}

describe("main calendar feed", () => {
  const ics = buildMainFeed(months, opts);
  const evs = events(unfold(ics));

  it("is a valid calendar with CRLF lines no longer than 75 octets", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    for (const line of ics.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });

  it("has all twelve sessions with stable ids, in UTC, with two reminders", () => {
    const sessions = evs.filter((e) => /UID:session-2027-\d\d@/.test(e));
    expect(sessions).toHaveLength(12);
    expect(sessions[1]).toContain("UID:session-2027-02@thewomanbehindthepractice.com");
    expect(sessions[1]).toContain("DTSTART:20270219T180000Z");
    expect(sessions[1]).toContain("DTEND:20270219T193000Z");
    expect(sessions[1]).toContain("SUMMARY:The Woman Behind the Practice: February\\, Energy");
    expect(sessions[1]).toContain("TRIGGER:-P1D");
    expect(sessions[1]).toContain("TRIGGER:-PT15M");
    expect(sessions[1]).toContain("https://zoom.us/j/123");
  });

  it("keeps the same ids when Leah moves a date, and raises the sequence", () => {
    const moved = months.map((m) => (m.month === 2 ? { ...m, session_at: new Date("2027-02-26T18:00:00Z"), updated_at: new Date("2026-12-10T00:00:00Z") } : m));
    const after = events(unfold(buildMainFeed(moved, opts)));
    const uids = (list: string[]) => list.map((e) => e.match(/UID:(.*)/)![1]).sort();
    expect(uids(after)).toEqual(uids(evs));
    const seq = (list: string[]) => Number(list.find((e) => e.includes("UID:session-2027-02@"))!.match(/SEQUENCE:(\d+)/)![1]);
    expect(seq(after)).toBeGreaterThan(seq(evs));
  });

  it("includes the monthly themes, the workshop and the quarterly check ins, but no Book Club", () => {
    expect(evs.filter((e) => e.includes("UID:theme-2027-"))).toHaveLength(12);
    expect(evs.some((e) => e.includes("Pier Sixty-Six"))).toBe(true);
    expect(evs.filter((e) => e.includes("Capacity check in"))).toHaveLength(3);
    expect(evs.some((e) => e.includes("Book Club"))).toBe(false);
  });
});

describe("Book Club feed", () => {
  it("is empty until she taps Count me in", () => {
    expect(events(buildBookClubFeed(months, { ...opts, optedIn: false }))).toHaveLength(0);
  });
  it("adds the book on the 1st and a check in on the last Friday", () => {
    const evs = events(unfold(buildBookClubFeed(months, { ...opts, optedIn: true })));
    expect(evs.length).toBe(24);
    const feb = evs.filter((e) => e.includes("-2027-02@"));
    expect(feb.some((e) => e.includes("DTSTART;VALUE=DATE:20270201") && e.includes("Book Club: Energy Leadership"))).toBe(true);
    expect(feb.some((e) => e.includes("DTSTART;VALUE=DATE:20270226"))).toBe(true);
  });
});

describe("line folding", () => {
  it("never splits a character", () => {
    const folded = foldLine(`DESCRIPTION:${"é".repeat(80)}`);
    for (const l of folded.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(`DESCRIPTION:${"é".repeat(80)}`);
  });
});
