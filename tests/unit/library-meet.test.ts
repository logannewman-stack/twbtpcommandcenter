import { describe, expect, it } from "vitest";
import { canSee, isNew } from "@/lib/library";
import { buildMeetCharts, MIN_ANSWERS, type ProfileForCharts } from "@/lib/meet";

describe("the Library", () => {
  const practice = { levels: ["legacy", "concierge"], hidden: false };
  const forAll = { levels: ["becoming", "legacy", "concierge"], hidden: false };

  it("keeps practice tools from The Becoming Year", () => {
    expect(canSee(practice, { level: "becoming", role: "member" })).toBe(false);
    expect(canSee(practice, { level: "legacy", role: "member" })).toBe(true);
    expect(canSee(practice, { level: "concierge", role: "member" })).toBe(true);
    expect(canSee(forAll, { level: "becoming", role: "member" })).toBe(true);
  });

  it("hides hidden items from members but not from Leah", () => {
    expect(canSee({ ...forAll, hidden: true }, { level: "legacy", role: "member" })).toBe(false);
    expect(canSee({ ...practice, hidden: true }, { level: "becoming", role: "admin" })).toBe(true);
  });

  it("marks items added since her last visit", () => {
    expect(isNew({ added_at: new Date("2027-02-10") }, new Date("2027-02-01"))).toBe(true);
    expect(isNew({ added_at: new Date("2027-01-10") }, new Date("2027-02-01"))).toBe(false);
    expect(isNew({ added_at: new Date("2027-01-10") }, null)).toBe(false);
  });
});

function profile(i: number, extra: Partial<ProfileForCharts> = {}): ProfileForCharts {
  return {
    member_id: `m${i}`, first_name: `Woman${i}`, last_name: "X", city: null, state: null, birthday_month: null, birthday_day: null,
    years_in_dentistry: null, kids_count: null, candy: null, favorite_color: null, enneagram: null, why_dentistry_themes: null,
    hardest_part: null, hardest_part_anonymous: true, ...extra,
  };
}

describe("Meet the Twenty charts", () => {
  it(`stay hidden until ${MIN_ANSWERS} women answer`, () => {
    const two = [profile(1, { candy: "Twix" }), profile(2, { candy: "Twix" }), profile(3)];
    expect(buildMeetCharts(two, 20, { month: 2, day: 10 }).candy.show).toBe(false);
    const three = [profile(1, { candy: "Twix" }), profile(2, { candy: "Twix" }), profile(3, { candy: "Kit Kat" })];
    expect(buildMeetCharts(three, 20, { month: 2, day: 10 }).candy.show).toBe(true);
  });

  it("only show anonymous hardest part answers, and only three or more, never with names", () => {
    const ps = [
      profile(1, { hardest_part: "Saying no", hardest_part_anonymous: true }),
      profile(2, { hardest_part: "Payroll weeks", hardest_part_anonymous: true }),
      profile(3, { hardest_part: "Being on call", hardest_part_anonymous: false }),
    ];
    expect(buildMeetCharts(ps, 20, { month: 2, day: 10 }).hardest.show).toBe(false);
    const more = [...ps, profile(4, { hardest_part: "Feeling alone at the top", hardest_part_anonymous: true })];
    const charts = buildMeetCharts(more, 20, { month: 2, day: 10 });
    expect(charts.hardest.show).toBe(true);
    expect(charts.hardest.quotes).toHaveLength(3);
    expect(charts.hardest.quotes).not.toContain("Being on call");
    expect(JSON.stringify(charts.hardest)).not.toMatch(/Woman/);
  });
});
