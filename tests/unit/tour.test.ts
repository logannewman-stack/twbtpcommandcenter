import { describe, expect, it } from "vitest";
import { tourFor, type TourWho } from "@/lib/tour";

const DASHES = /[‐-―−-]/;

function keys(who: TourWho) {
  return tourFor(who).map((s) => s.key);
}

describe("the walkthrough", () => {
  it("walks a member through the rooms of the menu, in order", () => {
    const k = keys({ role: "member", level: "legacy", firstName: "Jenna" });
    expect(k[0]).toBe("hello");
    expect(k).toEqual(expect.arrayContaining(["welcome", "room", "library", "blueprint", "year", "table", "wall", "book", "meet", "me"]));
    expect(k.at(-1)).toBe("me");
    expect(k).not.toContain("line");
    expect(k).not.toContain("courses");
  });

  it("adds the private line for the Concierge Year and courses when she has one", () => {
    expect(keys({ role: "member", level: "concierge", firstName: "Priya" })).toContain("line");
    expect(keys({ role: "member", level: "becoming", firstName: "Ana", hasCourses: true })).toContain("courses");
  });

  it("gives a course client her courses and account, nothing from the Lounge", () => {
    const k = keys({ role: "client", firstName: "Kelly" });
    expect(k).toEqual(["hello", "courses", "lesson", "room", "account"]);
  });

  it("shows Leah her private lines on the Desk, and not her team", () => {
    expect(keys({ role: "admin", firstName: "Leah" })).toContain("lines");
    expect(keys({ role: "admin", firstName: "Leah" })).toContain("rooms");
    const team = keys({ role: "admin", team: true, firstName: "Sam" });
    expect(team).toContain("desk");
    expect(team).not.toContain("lines");
    expect(team).not.toContain("rooms");
  });

  it("follows the house copy rules on every stop", () => {
    const everyone: TourWho[] = [
      { role: "member", level: "becoming", firstName: "Ana", hasCourses: true },
      { role: "member", level: "legacy", firstName: "Jenna" },
      { role: "member", level: "concierge", firstName: "Priya", hasCourses: true },
      { role: "client", firstName: "Kelly" },
      { role: "admin", firstName: "Leah" },
      { role: "admin", team: true, firstName: "Sam" },
    ];
    for (const who of everyone) {
      for (const s of tourFor(who)) {
        const text = `${s.title} ${s.body}`;
        expect(text, s.key).not.toMatch(DASHES);
        expect(text, s.key).not.toMatch(/\bAI\b/);
        expect(text, s.key).not.toMatch(/overdue|incomplete|you missed/i);
        expect(s.href.startsWith("/"), s.key).toBe(true);
      }
    }
  });

  it("greets her by her first name", () => {
    expect(tourFor({ role: "member", level: "legacy", firstName: "Jenna" })[0].title).toContain("Jenna");
  });
});
