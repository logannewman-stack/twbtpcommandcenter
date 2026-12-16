import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { makeBuddyGroups } from "@/lib/buddies";
import { fridayOf, isSummaryTime } from "@/lib/data/summary";
import { allowsEmail, type EmailChoices } from "@/lib/email/send";
import { enrollmentFromCheckout, parseAssessment, verifyStripeSignature } from "@/lib/webhooks";

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const pairKey = (a: string, b: string) => [a, b].sort().join("|");
function pairsOf(groups: string[][]) {
  const out = new Set<string>();
  for (const g of groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) out.add(pairKey(g[i], g[j]));
  return out;
}

describe("Becoming Buddies", () => {
  const twenty = Array.from({ length: 20 }, (_, i) => `w${i + 1}`);

  it("pairs everyone exactly once", () => {
    const { groups } = makeBuddyGroups(twenty, [], seeded(1));
    expect(groups.every((g) => g.length === 2)).toBe(true);
    expect(groups.flat().sort()).toEqual([...twenty].sort());
  });

  it("makes one trio when the count is odd", () => {
    const { groups } = makeBuddyGroups(twenty.slice(0, 19), [], seeded(2));
    expect(groups.filter((g) => g.length === 3)).toHaveLength(1);
    expect(groups.flat()).toHaveLength(19);
  });

  it("avoids repeating any past pair across four seasons", () => {
    const history: string[][] = [];
    for (let season = 1; season <= 4; season++) {
      const { groups, repeats } = makeBuddyGroups(twenty, history, seeded(season * 7));
      expect(repeats).toBe(0);
      const before = pairsOf(history);
      for (const p of pairsOf(groups)) expect(before.has(p)).toBe(false);
      history.push(...groups);
    }
  });
});

describe("email choices and quiet week", () => {
  const on: EmailChoices = { friday_summary: true, session_reminder: true, replies: true, buddy: true, blueprint: true, quiet_until: null };
  const at = new Date("2027-02-12T12:00:00Z");
  const quiet = { ...on, quiet_until: new Date("2027-02-15T06:00:00Z") };

  it("a quiet week stops the Friday summary and instant alerts", () => {
    expect(allowsEmail(on, "friday_summary", at)).toBe(true);
    expect(allowsEmail(quiet, "friday_summary", at)).toBe(false);
    expect(allowsEmail(quiet, "reply_alert", at)).toBe(false);
    expect(allowsEmail(quiet, "buddy_message", at)).toBe(false);
  });

  it("session reminders and Blueprint news still send in a quiet week", () => {
    expect(allowsEmail(quiet, "session_reminder", at)).toBe(true);
    expect(allowsEmail(quiet, "blueprint_ready", at)).toBe(true);
  });

  it("a quiet week ends on Monday", () => {
    expect(allowsEmail(quiet, "friday_summary", new Date("2027-02-19T12:00:00Z"))).toBe(true);
  });

  it("each kind can be turned off", () => {
    expect(allowsEmail({ ...on, replies: false }, "reply_alert", at)).toBe(false);
    expect(allowsEmail({ ...on, session_reminder: false }, "session_reminder", at)).toBe(false);
  });

  it("the Friday summary goes from 6 a.m. Friday in her own time zone", () => {
    const fri11utc = new Date("2027-02-12T11:30:00Z"); // 5:30 Central, 6:30 Eastern
    expect(isSummaryTime(fri11utc, "America/New_York")).toBe(true);
    expect(isSummaryTime(fri11utc, "America/Chicago")).toBe(false);
    expect(isSummaryTime(new Date("2027-02-11T15:00:00Z"), "America/Chicago")).toBe(false);
    expect(fridayOf(new Date("2027-02-14T15:00:00Z"), "America/Chicago")).toBe("2027-02-12");
    expect(fridayOf(new Date("2027-02-12T15:00:00Z"), "America/Chicago")).toBe("2027-02-12");
  });
});

describe("checkout webhook", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ hello: "world" });
  const sign = (t: number, b = body) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${b}`).digest("hex")}`;
  const nowSec = 1_800_000_000;

  it("accepts a correct signature and refuses a wrong, missing or stale one", () => {
    expect(verifyStripeSignature(body, sign(nowSec), secret, nowSec)).toBe(true);
    expect(verifyStripeSignature(`${body} `, sign(nowSec), secret, nowSec)).toBe(false);
    expect(verifyStripeSignature(body, null, secret, nowSec)).toBe(false);
    expect(verifyStripeSignature(body, sign(nowSec - 3600), secret, nowSec)).toBe(false);
  });

  it("reads her name, level and plan", () => {
    const e = enrollmentFromCheckout({
      id: "cs_1",
      customer_details: { email: "Jenna@Example.com", name: "Jenna Lee Morales" },
      metadata: { level: "The Leadership Legacy", payment_plan: "6 months" },
    })!;
    expect(e).toMatchObject({ email: "jenna@example.com", firstName: "Jenna", lastName: "Lee Morales", level: "legacy", paymentPlan: "6", levelGuessed: false });
  });

  it("reads the level and plan the landing page puts on its Payment Links", () => {
    const e = enrollmentFromCheckout({ id: "cs_3", customer_details: { email: "p@b.co", name: "Priya Shah" }, client_reference_id: "concierge_6" })!;
    expect(e).toMatchObject({ level: "concierge", paymentPlan: "6", levelGuessed: false });
    const full = enrollmentFromCheckout({ id: "cs_4", customer_email: "m@b.co", client_reference_id: "becoming_full" })!;
    expect(full).toMatchObject({ level: "becoming", paymentPlan: "full", levelGuessed: false });
    const legacy = enrollmentFromCheckout({ id: "cs_5", customer_email: "j@b.co", client_reference_id: "legacy_12", metadata: {} })!;
    expect(legacy).toMatchObject({ level: "legacy", paymentPlan: "12", levelGuessed: false });
  });

  it("lets metadata win over the link's reference", () => {
    const e = enrollmentFromCheckout({
      id: "cs_6",
      customer_email: "a@b.co",
      client_reference_id: "becoming_3",
      metadata: { level: "concierge", payment_plan: "full" },
    })!;
    expect(e).toMatchObject({ level: "concierge", paymentPlan: "full" });
  });

  it("falls back to The Becoming Year and flags it when the level is missing", () => {
    const e = enrollmentFromCheckout({ id: "cs_2", customer_email: "a@b.co", metadata: {} })!;
    expect(e.level).toBe("becoming");
    expect(e.levelGuessed).toBe(true);
    expect(e.paymentPlan).toBe("full");
  });
});

describe("assessment results", () => {
  it("need an email and five scores from 5 to 25", () => {
    const ok = parseAssessment({ email: "A@B.co", scores: { energy: 5, emotional: 25, decision: 10, leadership: 14, relationship: 20 } });
    expect(ok?.email).toBe("a@b.co");
    expect(parseAssessment({ email: "a@b.co", scores: { energy: 4, emotional: 25, decision: 10, leadership: 14, relationship: 20 } })).toBeNull();
    expect(parseAssessment({ email: "nope", scores: {} })).toBeNull();
  });
});
