import { describe, expect, it } from "vitest";
import { DOWNLOAD_ONLY_AT, YEAR_WRAPS_AT, phaseFor } from "@/lib/lifecycle";

const member = { role: "member", status: "active" };

describe("the year's arc", () => {
  it("is open during the year", () => {
    expect(phaseFor(member, new Date("2027-06-01T12:00:00Z"))).toBe("open");
    expect(phaseFor(member, new Date("2027-12-31T23:00:00Z"))).toBe("open"); // still the 31st in Central
  });

  it("wraps at midnight Central on January 1", () => {
    expect(YEAR_WRAPS_AT.toISOString()).toBe("2028-01-01T06:00:00.000Z");
    expect(phaseFor(member, new Date("2028-01-01T06:00:00Z"))).toBe("read_only");
  });

  it("is read only for 90 days, then download only", () => {
    expect(DOWNLOAD_ONLY_AT.toISOString()).toBe("2028-03-31T06:00:00.000Z");
    expect(phaseFor(member, new Date("2028-03-30T12:00:00Z"))).toBe("read_only");
    expect(phaseFor(member, new Date("2028-03-31T06:00:00Z"))).toBe("download_only");
  });

  it("is read only early when Leah sets her to Alumna", () => {
    expect(phaseFor({ role: "member", status: "alumna" }, new Date("2027-08-01T12:00:00Z"))).toBe("read_only");
  });

  it("keeps Leah's door open", () => {
    expect(phaseFor({ role: "admin", status: "active" }, new Date("2028-06-01T12:00:00Z"))).toBe("open");
  });
});
