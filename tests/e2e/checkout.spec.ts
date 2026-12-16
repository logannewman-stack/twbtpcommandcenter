import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import { db } from "./helpers";

// The landing page's two connections: a paid Stripe checkout invites her at the level she chose,
// and her Capacity Assessment scores wait for her until she enrolls.
const EMAIL = "olivia.checkout@example.org";
const STRIPE_SECRET = "whsec_e2e_only";
const ASSESSMENT_SECRET = "e2e-assessment-secret";

function signed(body: string, secret = STRIPE_SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`, "utf8").digest("hex");
  return { "stripe-signature": `t=${t},v1=${v1}`, "content-type": "application/json" };
}

function checkoutEvent(email: string, ref: string) {
  return JSON.stringify({
    id: "evt_e2e",
    type: "checkout.session.completed",
    data: {
      object: {
        id: `cs_e2e_${ref}`,
        payment_status: "paid",
        client_reference_id: ref,
        customer_details: { email, name: "Olivia Checkout" },
        metadata: {},
      },
    },
  });
}

const scores = { energy: 12, emotional: 16, decision: 20, leadership: 9, relationship: 14 };

test.afterAll(async () => {
  await db`delete from assessments where lower(email) = ${EMAIL}`;
  await db`delete from members where lower(email) = ${EMAIL}`;
  // The connection is shared with the files that run after this one; lounge.spec.ts closes it.
});

test("a quiz result waits, then a Payment Link checkout invites her at her level with her scores", async ({ request }) => {
  // The assessment arrives first, before she has enrolled.
  const unauthorized = await request.post("/lounge/api/assessment", { data: { email: EMAIL, scores } });
  expect(unauthorized.status()).toBe(401);
  const result = { email: EMAIL, taken_at: "2026-12-16T15:00:00Z", scores, answers: Array(25).fill(3), reflection: "More of me." };
  const first = await request.post("/lounge/api/assessment", { data: result, headers: { authorization: `Bearer ${ASSESSMENT_SECRET}` } });
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ ok: true, attached: false });
  const again = await request.post("/lounge/api/assessment", { data: result, headers: { authorization: `Bearer ${ASSESSMENT_SECRET}` } });
  expect(await again.json()).toMatchObject({ ok: true, duplicate: true });

  // A forged checkout is refused.
  const forged = await request.post("/lounge/api/webhooks/stripe", { data: checkoutEvent(EMAIL, "concierge_6"), headers: signed(checkoutEvent(EMAIL, "concierge_6"), "whsec_wrong") });
  expect(forged.status()).toBe(400);

  // Her checkout from the landing page carries "concierge_6" on the Payment Link.
  const body = checkoutEvent(EMAIL, "concierge_6");
  const paid = await request.post("/lounge/api/webhooks/stripe", { data: body, headers: signed(body) });
  expect(paid.status()).toBe(200);
  expect(await paid.json()).toMatchObject({ received: true, created: true });
  const [m] = await db<{ id: string; level: string; payment_plan: string; role: string }[]>`
    select id, level, payment_plan, role from members where lower(email) = ${EMAIL}`;
  expect(m).toMatchObject({ level: "concierge", payment_plan: "6", role: "member" });

  // Stripe sending it again changes nothing.
  const repeat = await request.post("/lounge/api/webhooks/stripe", { data: body, headers: signed(body) });
  expect(await repeat.json()).toMatchObject({ received: true, created: false });
  const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from members where lower(email) = ${EMAIL}`;
  expect(n).toBe(1);

  // Her scores are hers now.
  const [a] = await db<{ member_id: string | null; decision: number }[]>`select member_id, decision from assessments where lower(email) = ${EMAIL}`;
  expect(a).toMatchObject({ member_id: m.id, decision: 20 });
});

test.describe("the open preview", () => {
  test.use({ baseURL: "http://localhost:3101" });

  test("refuses real checkouts and quiz results, and runs no scheduled email", async ({ request }) => {
    const body = checkoutEvent("someone.real@example.org", "becoming_full");
    const paid = await request.post("/lounge/api/webhooks/stripe", { data: body, headers: signed(body) });
    expect(paid.status()).toBe(503);
    const quiz = await request.post("/lounge/api/assessment", {
      data: { email: "someone.real@example.org", scores },
      headers: { authorization: `Bearer ${ASSESSMENT_SECRET}` },
    });
    expect(quiz.status()).toBe(503);
    const cron = await request.get("/lounge/api/cron/hourly", { headers: { authorization: "Bearer e2e-cron" } });
    expect(await cron.json()).toMatchObject({ skipped: "preview" });
  });
});
