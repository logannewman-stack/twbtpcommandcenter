import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fridaySummaryEmail, type FridaySummaryData } from "@/lib/email/templates";
import { describeWeeklyImport, readWeeklyParts, readWeeklySetting, type WeeklyImport } from "@/lib/setup/weekly-import";
import { addDays, formatIsoDay, mondayOf, weekOf } from "@/lib/time";
import { isMonday, paragraphs, parseWeeklyFile, readCells, readSheetBytes, sessionInWeek, shortTheme, weekLabel, weekMonth, workshopInWeek } from "@/lib/weekly";
import { SAMPLE_WEEKLY_NOTES, WEEKLY_HEADER, weeklyRow } from "../fixtures/weekly-notes";

describe("This Week from Leah: the week turns over on Monday at 6 a.m. her time", () => {
  it("still shows last week's until 6 a.m. Monday, then this week's", () => {
    // Monday, January 11, 2027 in Chicago (UTC minus 6 in winter).
    expect(weekOf(new Date("2027-01-11T11:59:00Z"), "America/Chicago")).toBe("2027-01-04"); // 5:59 a.m.
    expect(weekOf(new Date("2027-01-11T12:00:00Z"), "America/Chicago")).toBe("2027-01-11"); // 6:00 a.m.
    expect(weekOf(new Date("2027-01-18T05:59:00Z"), "America/Chicago")).toBe("2027-01-11"); // Sunday night
  });

  it("is each woman's own morning: New York has the new week an hour before Chicago, Los Angeles two hours after", () => {
    const at = new Date("2027-01-11T11:30:00Z"); // 6:30 Eastern, 5:30 Central, 3:30 Pacific
    expect(weekOf(at, "America/New_York")).toBe("2027-01-11");
    expect(weekOf(at, "America/Chicago")).toBe("2027-01-04");
    expect(weekOf(at, "America/Los_Angeles")).toBe("2027-01-04");
  });

  it("holds through summer time, and on launch day shows the week of January 11", () => {
    expect(weekOf(new Date("2027-07-05T10:59:00Z"), "America/Chicago")).toBe("2027-06-28"); // 5:59 a.m. CDT
    expect(weekOf(new Date("2027-07-05T11:00:00Z"), "America/Chicago")).toBe("2027-07-05"); // 6:00 a.m. CDT
    expect(weekOf(new Date("2027-01-14T18:00:00Z"), "America/Chicago")).toBe("2027-01-11");
    // A plain Monday, for the things that are not on the 6 a.m. rule.
    expect(mondayOf(new Date("2027-01-11T11:59:00Z"), "America/Chicago")).toBe("2027-01-11");
  });

  it("counts days and names them without a time zone getting in the way", () => {
    expect(addDays("2027-12-27", 7)).toBe("2028-01-03");
    expect(addDays("2027-03-01", -7)).toBe("2027-02-22");
    expect(formatIsoDay("2027-01-04")).toBe("January 4");
    expect(isMonday("2027-01-04")).toBe(true);
    expect(isMonday("2027-01-05")).toBe(false);
  });
});

describe("Leah's file of weekly notes", () => {
  it("reads her columns, with commas, quotes and line breaks inside a cell", () => {
    const r = parseWeeklyFile("\uFEFF" + SAMPLE_WEEKLY_NOTES);
    expect(r.problems).toEqual([]);
    expect(r.weeks.map((w) => w.weekOf)).toEqual(["2027-01-11", "2027-03-01", "2027-03-22", "2027-09-20"]);
    expect(r.weeks[0]).toMatchObject({ month: 1, theme: "The Woman Behind the Practice", season: "Becoming Aware", note: "A made up note, with a comma in it.", oneThing: "One made up thing.", line: "A made up line." });
    expect(r.weeks[1].note).toBe("First paragraph of a made up note.\n\nSecond paragraph.");
    expect(r.weeks[1].session).toBeNull();
    expect(r.weeks[3].session).toBe("Workshop Thursday, September 23, Pier Sixty-Six");
    expect(readCells('a,"b ""c"", d"\r\ne\tf')).toEqual([["a", 'b "c", d'], ["e\tf"]]);
  });

  it("reads cells copied from a sheet (tabs), and dates written the short way", () => {
    const text = [WEEKLY_HEADER.replace(/,/g, "\t"), ["1/4/2027", "January", "Theme", "Season", "Title", "Note", "Thing", "Question?", "Line", "", "", ""].join("\t")].join("\n");
    const r = parseWeeklyFile(text);
    expect(r.problems).toEqual([]);
    expect(r.weeks[0]).toMatchObject({ weekOf: "2027-01-04", month: 1, title: "Title", question: "Question?" });
  });

  it("leaves out a row it can't use and says which row, never what it said", () => {
    const text = [
      WEEKLY_HEADER,
      weeklyRow("2027-01-05", "January", "T", "S", "Not a Monday", "Note", "", "Question?", "", "", "", ""),
      weeklyRow("2027-01-11", "January", "T", "S", "", "Note", "", "Question?", "", "", "", ""),
      weeklyRow("2027-01-18", "January", "T", "S", "Good", "Note", "", "Question?", "", "", "", ""),
      weeklyRow("2027-01-18", "January", "T", "S", "The same week twice", "Note", "", "Question?", "", "", "", ""),
    ].join("\n");
    const r = parseWeeklyFile(text);
    expect(r.weeks.map((w) => w.title)).toEqual(["Good"]);
    expect(r.problems).toHaveLength(3);
    expect(r.problems.join(" ")).toMatch(/Row 2/);
    expect(r.problems.join(" ")).not.toMatch(/Not a Monday|The same week twice/);
  });

  it("is read as what the spreadsheet saved: UTF-8, Excel's plain CSV (Windows 1252) or its Unicode Text (UTF-16)", () => {
    const text = "week_of,title\n2027-01-04,Leah\u2019s \u201cmade up\u201d title \u2026 caf\u00e9";
    expect(readSheetBytes(Buffer.from(text, "utf8"))).toBe(text);
    expect(readSheetBytes(Buffer.from(`\uFEFF${text}`, "utf8")).replace(/^\uFEFF/, "")).toBe(text);
    // Windows 1252: one byte each for the curly marks, which are not valid UTF-8 on their own.
    const cp1252: Record<string, number> = { "\u2019": 0x92, "\u201c": 0x93, "\u201d": 0x94, "\u2026": 0x85, "\u00e9": 0xe9 };
    const older = Uint8Array.from([...text].map((c) => cp1252[c] ?? c.charCodeAt(0)));
    expect(readSheetBytes(older)).toBe(text);
    expect(readSheetBytes(older)).not.toContain("\uFFFD");
    // UTF-16, as Excel's "Unicode Text" saves it, with its byte order mark.
    const wide = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
    expect(readSheetBytes(wide).replace(/^\uFEFF/, "")).toBe(text);
  });

  it("comes out of the Vercel setting plain, gzipped or in base64, and gives nothing for a broken one", () => {
    expect(readWeeklySetting(undefined)).toBe("");
    expect(readWeeklySetting(SAMPLE_WEEKLY_NOTES)).toBe(SAMPLE_WEEKLY_NOTES);
    expect(readWeeklySetting(`gzip:${gzipSync(Buffer.from(SAMPLE_WEEKLY_NOTES)).toString("base64")}`)).toBe(SAMPLE_WEEKLY_NOTES);
    expect(readWeeklySetting(`base64:${Buffer.from(SAMPLE_WEEKLY_NOTES).toString("base64")}`)).toBe(SAMPLE_WEEKLY_NOTES);
    expect(readWeeklySetting("gzip:not really")).toBe("");
  });

  it("can arrive in pieces, each checked on its own, so one bad piece never spoils the rest", () => {
    const lines = SAMPLE_WEEKLY_NOTES.split("\r\n");
    const pack = (rows: string[]) => `gzip:${gzipSync(Buffer.from([lines[0], ...rows].join("\r\n"))).toString("base64")}`;
    const one = pack(lines.slice(1, 3));
    const two = pack(lines.slice(3));
    const whole = readWeeklyParts({ WEEKLY_NOTES_1: one, WEEKLY_NOTES_2: two });
    expect(whole.set).toEqual(["WEEKLY_NOTES_1", "WEEKLY_NOTES_2"]);
    expect(whole.unreadable).toEqual([]);
    expect(parseWeeklyFile(whole.text).weeks.map((w) => w.weekOf)).toEqual(["2027-01-11", "2027-03-01", "2027-03-22", "2027-09-20"]);
    // A note of two paragraphs keeps the empty line between them, in whichever piece it rides.
    expect(paragraphs(parseWeeklyFile(whole.text).weeks[1].note)).toEqual(["First paragraph of a made up note.", "Second paragraph."]);
    // Pieces saved from a sheet (a byte order mark, an empty line at the end) read the same.
    const fromSheet = `gzip:${gzipSync(Buffer.from(`\uFEFF${[lines[0], ...lines.slice(3)].join("\r\n")}\r\n\r\n`)).toString("base64")}`;
    expect(readWeeklyParts({ WEEKLY_NOTES_1: one, WEEKLY_NOTES_2: fromSheet }).text).toBe(whole.text);
    // Base64 may be broken into lines or spaced out, as a settings page might leave it.
    const spaced = `gzip:${two.slice(5).replace(/(.{40})/g, "$1 \n")}`;
    expect(readWeeklyParts({ WEEKLY_NOTES_1: one, WEEKLY_NOTES_2: spaced }).text).toBe(whole.text);
    // One character wrong in a piece: that piece is named and left out, the other still loads.
    const at = 5 + Math.floor((two.length - 5) / 2);
    const broken = two.slice(0, at) + (two[at] === "A" ? "B" : "A") + two.slice(at + 1);
    const part = readWeeklyParts({ WEEKLY_NOTES_1: one, WEEKLY_NOTES_2: broken });
    expect(part.unreadable).toEqual(["WEEKLY_NOTES_2"]);
    expect(parseWeeklyFile(part.text).weeks.map((w) => w.weekOf)).toEqual(["2027-01-11", "2027-03-01"]);
    // The file in one setting still works, and nothing set gives nothing.
    expect(parseWeeklyFile(readWeeklyParts({ WEEKLY_NOTES: SAMPLE_WEEKLY_NOTES }).text).weeks).toHaveLength(4);
    expect(readWeeklyParts({})).toEqual({ text: "", set: [], unreadable: [] });
  });

  it("is described in the deploy log in counts and dates only", () => {
    const r: WeeklyImport = { weeks: 52, first: "2027-01-04", last: "2027-12-27", added: 49, filled: 3, kept: 0, questionsKept: 0, unreadable: 0, sessionWeeks: 12, sessionsMatched: 12, otherGatherings: 1, at: "2026-12-28T00:00:00.000Z" };
    const text = describeWeeklyImport(r);
    expect(text).toContain("52 weeks, January 4 through December 27");
    expect(text).toContain("12 of 12 match the calendar");
  });
});

describe("the card's label, and the gathering on a session week", () => {
  it("is month, season and the short theme", () => {
    expect(weekLabel({ week_of: "2027-01-11", month: 1, season: "Becoming Aware", theme: "The Woman Behind the Practice" })).toBe("January · Becoming Aware · Identity");
    expect(weekLabel({ week_of: "2027-03-01", month: 3, season: "Becoming Aware", theme: "Emotions: Feel It to Free It" })).toBe("March · Becoming Aware · Emotions");
    expect(shortTheme("Money: Enough Is a Decision")).toBe("Money");
  });

  it("falls back to the program's own season and the month's theme for a week Leah wrote by hand", () => {
    expect(weekLabel({ week_of: "2027-05-10", month: null, season: null, theme: null }, "Habits: Small on Purpose")).toBe("May · Season Two · Habits");
    expect(weekLabel({ week_of: "2027-05-10", month: null, season: null, theme: null })).toBe("May · Season Two");
  });

  it("keeps a week in the month its Monday is in, unless the file says otherwise", () => {
    expect(weekMonth({ week_of: "2027-03-29", month: null })).toBe(3);
    expect(weekMonth({ week_of: "2027-11-29", month: 11 })).toBe(11);
    expect(weekMonth({ week_of: "2026-12-28", month: null })).toBe(12);
  });

  it("finds the session that falls in a week, Monday through Sunday, and no other", () => {
    const months = [{ session_at: new Date("2027-01-15T18:00:00Z") }, { session_at: new Date("2027-02-19T18:00:00Z") }];
    expect(sessionInWeek(months, "2027-01-11")?.session_at.toISOString()).toBe("2027-01-15T18:00:00.000Z");
    expect(sessionInWeek(months, "2027-01-04")).toBeNull();
    expect(sessionInWeek(months, "2027-01-18")).toBeNull();
    expect(workshopInWeek("2027-09-20")).toBe(true);
    expect(workshopInWeek("2027-09-13")).toBe(false);
  });

  it("splits a note into its paragraphs", () => {
    expect(paragraphs("One.\n\nTwo.\r\n\r\n  Three.  ")).toEqual(["One.", "Two.", "Three."]);
    expect(paragraphs("  ")).toEqual([]);
  });
});

describe("Friday's summary", () => {
  const base: FridaySummaryData = {
    firstName: "Ana",
    monthName: "January",
    theme: "The Woman Behind the Practice",
    themeTitle: "Identity",
    next: null,
    newInLibrary: [],
    tableHighlights: [],
    wallHighlights: [],
    birthdays: [],
    leahNote: null,
    question: "A made up question?",
  };

  it("closes with Leah's line for the week, under its title", () => {
    const mail = fridaySummaryEmail({ ...base, weekLine: { title: "A Made Up Title", line: "A made up line to carry." } });
    expect(mail.html).toContain("This Week from Leah · A Made Up Title");
    expect(mail.html).toContain("A made up line to carry.");
    expect(mail.text).toContain("This Week from Leah: A Made Up Title");
    expect(mail.text.indexOf("A made up line to carry.")).toBeGreaterThan(mail.text.indexOf("A made up question?"));
  });

  it("says nothing about a line in a week that has none", () => {
    const mail = fridaySummaryEmail({ ...base, weekLine: null });
    expect(mail.html).not.toContain("This Week from Leah");
    expect(mail.text).not.toContain("This Week from Leah");
  });
});
