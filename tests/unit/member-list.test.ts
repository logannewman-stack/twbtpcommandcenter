import { readMemberListSetting } from "@/lib/setup/people-import";
import { describe, expect, it } from "vitest";
import { parsePeopleText, takenOnFrom } from "@/lib/people-lines";

// Shaped like Leah's member list in Google Sheets (copied cells arrive tab separated).
// Every name and address here is made up.
const HEADER = [
  "Name", "Status", "Level", "Email", "Capacity Assessment", "Energy", "Emotional", "Decision", "Leadership",
  "Relationship", "True north", "Word for 2027", "Blueprint", "Member folder", "Notes",
].join("\t");
const row = (...cells: string[]) => cells.join("\t");
const ANA = row("Ana Ruiz", "In", "The Leadership Legacy ($10000)", "ana@example.com", "Taken Dec 5", "13", "14", "14", "16", "22", "Energy", "Enjoy", "Full Blueprint done", "https://drive.google.com/drive/folders/x", "Also uses ana.ruiz@example.org. Sees the practice tools.");
const BEA = row("Dr. Bea Stone", "In", "The Becoming Year ($7000)", "bea@example.com", "Taken Dec 11", "20", "21", "21", "24", "21", "Relationship", "Steady", "Full Blueprint done", "", "Declined marketing emails; personal and program emails only.");
const CARA = row("Cara Lane", "Waiting to hear", "", "cara@example.com", "Taken Nov 29", "9", "7", "7", "7", "20", "Emotional", "", "Preview sent", "", "");
const DEE = row("Dee", "Waiting to hear", "", "", "Not yet", "", "", "", "", "", "", "", "", "", "Email needed");
const ELLA = row("Ella Moss", "In", "The Concierge Year", "", "Not yet", "", "", "", "", "", "", "", "", "", "");
const TODAY = new Date("2026-12-16T15:00:00Z");

describe("Leah's member list", () => {
  it("reads her sheet with its header: level, scores, true north and word for each woman", () => {
    const r = parsePeopleText([HEADER, ANA, BEA].join("\n"), TODAY);
    expect(r.fromSheet).toBe(true);
    expect(r.people).toHaveLength(2);
    const [ana, bea] = r.people;
    expect(ana).toMatchObject({ firstName: "Ana", lastName: "Ruiz", email: "ana@example.com", level: "legacy", trueNorth: "energy", word: "Enjoy" });
    expect(ana.scores).toEqual({ energy: 13, emotional: 14, decision: 14, leadership: 16, relationship: 22 });
    expect(ana.takenOn?.toISOString().slice(0, 10)).toBe("2026-12-05");
    expect(bea).toMatchObject({ honorific: "Dr.", firstName: "Bea", lastName: "Stone", level: "becoming", trueNorth: "relationship", word: "Steady" });
  });

  it("holds back anyone whose Status says she hasn't joined yet, and names her", () => {
    const r = parsePeopleText([HEADER, ANA, CARA, DEE].join("\n"), TODAY);
    expect(r.people.map((p) => p.email)).toEqual(["ana@example.com"]);
    expect(r.held).toEqual([
      { name: "Cara", status: "Waiting to hear" },
      { name: "Dee", status: "Waiting to hear" },
    ]);
    expect(r.problems).toEqual([]);
  });

  it("asks for an email when a woman who is in has none yet", () => {
    const r = parsePeopleText([HEADER, ELLA].join("\n"), TODAY);
    expect(r.people).toHaveLength(0);
    expect(r.problems).toEqual(["Ella Moss"]);
  });

  it("reads rows copied without the header", () => {
    const r = parsePeopleText([ANA, BEA, CARA].join("\n"), TODAY);
    expect(r.people.map((p) => [p.email, p.level, p.trueNorth, p.word])).toEqual([
      ["ana@example.com", "legacy", "energy", "Enjoy"],
      ["bea@example.com", "becoming", "relationship", "Steady"],
    ]);
    expect(r.people[1].scores?.leadership).toBe(24);
    // "Declined marketing emails" is a note, not her status.
    expect(r.held.map((h) => h.name)).toEqual(["Cara"]);
  });

  it("uses the Email column, not another address in the notes", () => {
    const r = parsePeopleText([HEADER, ANA].join("\n"), TODAY);
    expect(r.people[0].email).toBe("ana@example.com");
  });

  it("leaves out scores that aren't all there", () => {
    const partial = row("Fay Hill", "In", "Becoming", "fay@example.com", "Taken Dec 1", "12", "", "14", "16", "22", "", "", "", "", "");
    const r = parsePeopleText([HEADER, partial].join("\n"), TODAY);
    expect(r.people[0].scores).toBeUndefined();
    expect(r.people[0].level).toBe("becoming");
  });

  it("still reads plain lines the way it always has", () => {
    const r = parsePeopleText("Kelly Hart, kelly@example.com\nsam@example.org\nno email here", TODAY);
    expect(r.fromSheet).toBe(false);
    expect(r.people.map((p) => p.firstName)).toEqual(["Kelly", "Sam"]);
    expect(r.problems).toEqual(["no email here"]);
  });

  it("dates an assessment on the most recent such day", () => {
    expect(takenOnFrom("Taken Dec 5", TODAY)?.toISOString().slice(0, 10)).toBe("2026-12-05");
    expect(takenOnFrom("Taken Dec 20", TODAY)?.toISOString().slice(0, 10)).toBe("2025-12-20");
    expect(takenOnFrom("11/29", TODAY)?.toISOString().slice(0, 10)).toBe("2026-11-29");
    expect(takenOnFrom("Not yet", TODAY)).toBeUndefined();
  });
});

describe("MEMBER_LIST in Vercel", () => {
  it("reads the list as pasted, or encoded so tabs and line breaks survive", () => {
    const sheet = "Name\tStatus\tEmail\nAda Lovelace\tIn\tada@example.com";
    expect(readMemberListSetting(undefined)).toBe("");
    expect(readMemberListSetting("  ")).toBe("");
    expect(readMemberListSetting(sheet)).toBe(sheet);
    expect(readMemberListSetting(`base64:${Buffer.from(sheet).toString("base64")}`)).toBe(sheet);
  });
});
