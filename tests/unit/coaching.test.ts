import { describe, expect, it } from "vitest";
import { tourFor } from "@/lib/tour";
import { hasPrivateLine } from "@/lib/types";

describe("who has a private line with Leah", () => {
  const base = { role: "member" as const, level: "becoming" as const, coaching: false, status: "active" as const };
  it("The Concierge Year does", () => expect(hasPrivateLine({ ...base, level: "concierge" })).toBe(true));
  it("other levels don't, unless Leah coaches them", () => {
    expect(hasPrivateLine(base)).toBe(false);
    expect(hasPrivateLine({ ...base, coaching: true })).toBe(true);
  });
  it("a course client does once coaching is on", () => {
    expect(hasPrivateLine({ ...base, role: "client" })).toBe(false);
    expect(hasPrivateLine({ ...base, role: "client", coaching: true })).toBe(true);
  });
  it("never Leah or her team, and not while paused", () => {
    expect(hasPrivateLine({ ...base, role: "admin", level: "concierge", coaching: true })).toBe(false);
    expect(hasPrivateLine({ ...base, level: "concierge", status: "paused" })).toBe(false);
  });
});

describe("the tour for coaching and groups", () => {
  it("shows a coaching client her line and her group, before her account", () => {
    const stops = tourFor({ role: "client", firstName: "Kelly", hasLine: true, group: { id: "g1", name: "Spring Mastermind" } });
    expect(stops.map((s) => s.key)).toEqual(["hello", "courses", "lesson", "room", "line", "group", "account", "done"]);
    expect(stops.find((s) => s.key === "group")?.href).toBe("/groups/g1");
    expect(stops.find((s) => s.key === "line")?.body).toContain("coaching");
  });
  it("gives a Lounge woman with coaching her line, worded for coaching", () => {
    const stops = tourFor({ role: "member", level: "becoming", firstName: "Rachel", hasLine: true });
    expect(stops.find((s) => s.key === "line")?.body).toContain("coaching");
  });
  it("keeps the Concierge wording for The Concierge Year", () => {
    const stops = tourFor({ role: "member", level: "concierge", firstName: "Priya", hasLine: true });
    expect(stops.find((s) => s.key === "line")?.body).toContain("Concierge");
  });
});
