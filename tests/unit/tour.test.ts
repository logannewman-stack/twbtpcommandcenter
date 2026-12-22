import { describe, expect, it } from "vitest";
import { TOUR_ASKS_MAX, TOUR_ASK_GAP_DAYS, tourFor, tourOffer, tourOfferWords, type TourState, type TourWho } from "@/lib/tour";

const DASHES = /[‐-―−-]/;

function keys(who: TourWho) {
  return tourFor(who).map((s) => s.key);
}

const everyone: TourWho[] = [
  { role: "member", level: "becoming", firstName: "Ana", hasCourses: true },
  { role: "member", level: "legacy", firstName: "Jenna", group: { id: "g1", name: "Spring Mastermind" } },
  { role: "member", level: "concierge", firstName: "Priya", hasCourses: true },
  { role: "client", firstName: "Kelly" },
  { role: "client", firstName: "Kelly", hasLine: true, group: { id: "g1", name: "Spring Mastermind" } },
  { role: "admin", firstName: "Leah" },
  { role: "admin", team: true, firstName: "Sam" },
];

function follows(text: string, at: string) {
  expect(text, at).not.toMatch(DASHES);
  expect(text, at).not.toMatch(/\bAI\b/);
  expect(text, at).not.toMatch(/overdue|incomplete|you missed/i);
}

describe("the tour", () => {
  it("walks a member through the rooms of the menu, in order", () => {
    const k = keys({ role: "member", level: "legacy", firstName: "Jenna" });
    expect(k).toEqual(["hello", "welcome", "month", "library", "blueprint", "year", "table", "beside", "wall", "book", "meet", "room", "me", "done"]);
    expect(k).not.toContain("line");
    expect(k).not.toContain("courses");
  });

  it("adds the private line for the Concierge Year and courses when she has one", () => {
    expect(keys({ role: "member", level: "concierge", firstName: "Priya" })).toContain("line");
    expect(keys({ role: "member", level: "becoming", firstName: "Ana", hasCourses: true })).toContain("courses");
  });

  it("gives a course client her courses, her room and her account, nothing from the Lounge", () => {
    const k = keys({ role: "client", firstName: "Kelly" });
    expect(k).toEqual(["hello", "courses", "lesson", "room", "account", "done"]);
  });

  it("shows Leah her private lines and the rooms, and not her team", () => {
    const leah = keys({ role: "admin", firstName: "Leah" });
    expect(leah).toEqual(["hello", "desk", "care", "women", "courses", "people", "tending", "lines", "rooms", "done"]);
    const team = keys({ role: "admin", team: true, firstName: "Sam" });
    expect(team).toContain("desk");
    expect(team).not.toContain("lines");
    expect(team).not.toContain("rooms");
    // Nothing on a teammate's tour points her at what is Leah's alone.
    const words = tourFor({ role: "admin", team: true, firstName: "Sam" })
      .flatMap((s) => (s.key === "hello" ? [] : [s.body, ...(s.points ?? [])]))
      .join(" ");
    expect(words).not.toMatch(/private line|Her room|Notes shared with you|Your team/);
  });

  it("says what she can do in every room, not only what the room is", () => {
    for (const who of everyone) {
      const stops = tourFor(who);
      for (const s of stops.slice(1)) expect(s.points?.length ?? 0, `${who.role} ${s.key}`).toBeGreaterThanOrEqual(2);
      expect(stops.at(-1)?.key).toBe("done");
      expect(new Set(stops.map((s) => s.key)).size, "keys are unique").toBe(stops.length);
    }
  });

  it("follows the house copy rules on every stop", () => {
    for (const who of everyone) {
      for (const s of tourFor(who)) {
        follows([s.title, s.body, ...(s.points ?? [])].join(" "), s.key);
        expect(s.href.startsWith("/"), s.key).toBe(true);
      }
    }
  });

  it("greets her by her first name", () => {
    expect(tourFor({ role: "member", level: "legacy", firstName: "Jenna" })[0].title).toContain("Jenna");
  });
});

describe("the offer of the tour", () => {
  const now = new Date("2027-02-10T15:00:00Z");
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
  const fresh: TourState = { tour_seen_at: null, tour_taken_at: null, tour_asked_at: null, tour_asks: 0 };

  it("asks a woman at her first sign in", () => {
    expect(tourOffer(fresh, now)).toBe("first");
  });

  it("asks anyone who met the first tour and never took this one, the next time she comes", () => {
    expect(tourOffer({ ...fresh, tour_seen_at: daysAgo(40) }, now)).toBe("again");
  });

  it("never asks once she has taken it to the end", () => {
    expect(tourOffer({ ...fresh, tour_taken_at: daysAgo(1) }, now)).toBeNull();
    expect(tourOffer({ ...fresh, tour_seen_at: daysAgo(40), tour_taken_at: daysAgo(40) }, now)).toBeNull();
  });

  it("waits a few days after not now, then asks again", () => {
    const asked = (n: number): TourState => ({ ...fresh, tour_asked_at: daysAgo(n), tour_asks: 1 });
    expect(tourOffer(asked(0), now)).toBeNull();
    expect(tourOffer(asked(TOUR_ASK_GAP_DAYS - 1), now)).toBeNull();
    expect(tourOffer(asked(TOUR_ASK_GAP_DAYS), now)).toBe("again");
  });

  it("stops asking after a few not nows, however long it has been", () => {
    expect(tourOffer({ ...fresh, tour_asked_at: daysAgo(90), tour_asks: TOUR_ASKS_MAX }, now)).toBeNull();
    expect(tourOffer({ ...fresh, tour_asked_at: daysAgo(90), tour_asks: TOUR_ASKS_MAX - 1 }, now)).toBe("again");
  });

  it("words the question for each kind of person, within the house copy rules", () => {
    for (const offer of ["first", "again"] as const) {
      for (const role of ["member", "client", "admin"] as const) {
        const w = tourOfferWords(offer, { role, firstName: "Jenna" });
        follows(`${w.title} ${w.body} ${w.where}`, `${offer} ${role}`);
        expect(w.title).toContain("Jenna");
        expect(w.where).toBe(role === "client" ? "My Account" : "Get to Know Me");
      }
    }
    expect(tourOfferWords("first", { role: "member", firstName: "Jenna" }).body).toContain("Would you like a tour?");
  });
});
