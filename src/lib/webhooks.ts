// Checks for incoming webhooks. Pure functions (tested).
import { createHmac } from "node:crypto";
import { safeEqual } from "./crypto";

/**
 * Verify a Stripe-Signature header ("t=<unix>,v1=<hex>[,v1=<hex>]") against the raw body.
 * Stripe signs `${t}.${body}` with HMAC SHA256. We also refuse anything older than `toleranceSec`.
 */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "");
  if (!t || !/^\d+$/.test(t) || !sigs.length) return false;
  if (Math.abs(nowSec - Number(t)) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`, "utf8").digest("hex");
  return sigs.some((s) => safeEqual(s, expected));
}

export type Enrollment = {
  checkoutRef: string;
  email: string;
  firstName: string;
  lastName: string;
  level: "becoming" | "legacy" | "concierge";
  paymentPlan: "full" | "3" | "6" | "12";
  levelGuessed: boolean;
};

const LEVEL_WORDS: [RegExp, Enrollment["level"]][] = [
  [/concierge/i, "concierge"],
  [/legacy|leadership/i, "legacy"],
  [/becoming/i, "becoming"],
];

/**
 * Read an enrollment from a Stripe Checkout Session. The level (becoming, legacy or concierge) and
 * payment plan (full, 3, 6 or 12) come from metadata.level and metadata.payment_plan when the
 * checkout sets them. The landing page uses Stripe Payment Links, so rather than editing each link
 * in Stripe it adds client_reference_id to the link's address, as "<level>_<plan>" (concierge_6,
 * becoming_full), and Stripe copies it onto the session. Metadata wins when both are there.
 */
export function enrollmentFromCheckout(session: {
  id: string;
  customer_details?: { email?: string | null; name?: string | null } | null;
  customer_email?: string | null;
  metadata?: Record<string, string> | null;
  client_reference_id?: string | null;
}): Enrollment | null {
  const email = (session.customer_details?.email ?? session.customer_email ?? "").trim().toLowerCase();
  if (!email) return null;
  const md = session.metadata ?? {};
  const fullName = (md.name ?? session.customer_details?.name ?? "").trim().replace(/\s+/g, " ");
  const first = (md.first_name ?? "").trim() || fullName.split(" ")[0] || email.split("@")[0];
  const last = (md.last_name ?? "").trim() || (fullName.includes(" ") ? fullName.slice(fullName.indexOf(" ") + 1) : "");

  const [refLevel = "", refPlan = ""] = (session.client_reference_id ?? "").trim().toLowerCase().split(/[_\s]+/);
  const rawLevel = (md.level ?? "").trim() || refLevel;
  let level: Enrollment["level"] | null = null;
  for (const [re, key] of LEVEL_WORDS) if (re.test(rawLevel)) { level = key; break; }

  const rawPlan = (md.payment_plan ?? md.plan ?? (refPlan || "full")).toLowerCase();
  const n = rawPlan.match(/\d+/)?.[0];
  const paymentPlan: Enrollment["paymentPlan"] = n === "3" || n === "6" || n === "12" ? n : "full";

  return { checkoutRef: session.id, email, firstName: first, lastName: last, level: level ?? "becoming", paymentPlan, levelGuessed: level === null };
}

/** Scores from the Capacity Assessment, each 5 to 25. */
export type AssessmentPayload = {
  email: string;
  taken_at?: string;
  answers?: unknown;
  reflection?: string;
  scores: { energy: number; emotional: number; decision: number; leadership: number; relationship: number };
};

export function parseAssessment(body: unknown): AssessmentPayload | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  const s = (b.scores ?? b) as Record<string, unknown>;
  const keys = ["energy", "emotional", "decision", "leadership", "relationship"] as const;
  const scores = {} as AssessmentPayload["scores"];
  for (const k of keys) {
    const v = Number(s[k]);
    if (!Number.isInteger(v) || v < 5 || v > 25) return null;
    scores[k] = v;
  }
  const takenAt = typeof b.taken_at === "string" && !Number.isNaN(Date.parse(b.taken_at)) ? b.taken_at : undefined;
  const reflection = typeof b.reflection === "string" ? b.reflection.slice(0, 4000) : undefined;
  return { email, taken_at: takenAt, answers: b.answers, reflection, scores };
}
