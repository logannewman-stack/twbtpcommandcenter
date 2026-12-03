import { describe, expect, it } from "vitest";
import { bandFor, CAPACITIES, PROGRAM_MONTHS, seasonOf } from "@/lib/program";
import { formatTimeRange, programMonth, zonedToUtc } from "@/lib/time";

describe("capacity bands", () => {
  it.each([
    [5, "Ready for Attention"],
    [9, "Ready for Attention"],
    [10, "Feeling Stretched"],
    [14, "Feeling Stretched"],
    [15, "Growing Capacity"],
    [19, "Growing Capacity"],
    [20, "Current Strength"],
    [25, "Current Strength"],
  ])("%i is %s", (score, band) => {
    expect(bandFor(score)).toBe(band);
  });

  it("has five capacities", () => {
    expect(CAPACITIES.map((c) => c.key)).toEqual(["energy", "emotional", "decision", "leadership", "relationship"]);
  });
});

describe("the program year", () => {
  it("has twelve Friday sessions at noon Central", () => {
    expect(PROGRAM_MONTHS).toHaveLength(12);
    for (const m of PROGRAM_MONTHS) {
      const at = zonedToUtc(2027, m.month, m.sessionDay, 12, 0, "America/Chicago");
      const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "long" }).format(at);
      expect(weekday, `${m.theme} on ${m.sessionDay}`).toBe("Friday");
    }
  });

  it("handles daylight saving time", () => {
    expect(zonedToUtc(2027, 2, 19, 12, 0, "America/Chicago").toISOString()).toBe("2027-02-19T18:00:00.000Z");
    expect(zonedToUtc(2027, 3, 26, 12, 0, "America/Chicago").toISOString()).toBe("2027-03-26T17:00:00.000Z");
  });

  it("shows times in her own zone", () => {
    const at = zonedToUtc(2027, 2, 19, 12, 0, "America/Chicago");
    expect(formatTimeRange(at, 90, "America/Chicago")).toBe("Noon to 1:30 Central");
    expect(formatTimeRange(at, 90, "America/New_York")).toBe("1 to 2:30 p.m. Eastern");
    expect(formatTimeRange(at, 90, "America/Los_Angeles")).toBe("10 to 11:30 a.m. Pacific");
  });

  it("clamps the program month to 2027 and maps seasons", () => {
    expect(programMonth(new Date("2026-12-20T12:00:00Z"), "America/Chicago")).toBe(1);
    expect(programMonth(new Date("2028-01-05T12:00:00Z"), "America/Chicago")).toBe(12);
    expect([1, 3, 4, 6, 7, 9, 10, 12].map(seasonOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
});
