import { createMember, sendInvitation } from "@/lib/data/members";
import { env } from "@/lib/env";
import { enrollmentFromCheckout, verifyStripeSignature } from "@/lib/webhooks";

// Checkout to invitation: a paid checkout creates her member record and sends her invitation.
// Point the landing page's Stripe webhook at https://<domain>/lounge/api/webhooks/stripe
// for checkout.session.completed and checkout.session.async_payment_succeeded.
export async function POST(request: Request) {
  // The open preview holds only sample women and anyone can look around it, so nothing real goes in.
  // Stripe keeps retrying for three days, so a checkout made now still arrives once the database is connected.
  if (env.demo) return new Response("The Lounge isn't connected to its database yet", { status: 503 });
  const secret = env.stripeWebhookSecret;
  if (!secret) return new Response("Not configured", { status: 503 });
  const raw = await request.text();
  if (!verifyStripeSignature(raw, request.headers.get("stripe-signature"), secret)) {
    return new Response("Bad signature", { status: 400 });
  }

  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, unknown> & { id: string; payment_status?: string } } };
  const handled = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];
  if (!handled.includes(event.type)) return Response.json({ received: true, ignored: event.type });

  const session = event.data.object;
  // Bank transfers and similar finish later; wait for async_payment_succeeded.
  if (event.type === "checkout.session.completed" && session.payment_status === "unpaid") {
    return Response.json({ received: true, waiting: "payment" });
  }

  const enrollment = enrollmentFromCheckout(session as Parameters<typeof enrollmentFromCheckout>[0]);
  if (!enrollment) return Response.json({ received: true, skipped: "no email" });
  if (enrollment.levelGuessed) {
    console.warn(`[checkout] ${session.id} has no level in its metadata; added as The Becoming Year. Check it in Leah's Desk.`);
  }

  const { member, created } = await createMember({
    firstName: enrollment.firstName,
    lastName: enrollment.lastName,
    email: enrollment.email,
    level: enrollment.level,
    paymentPlan: enrollment.paymentPlan,
    checkoutRef: enrollment.checkoutRef,
  });
  // The invitation goes once per member, even if Stripe sends the event again.
  const invited = await sendInvitation(member);
  return Response.json({ received: true, member: member.id, created, invited });
}
