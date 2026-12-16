import { safeEqual } from "@/lib/crypto";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";
import { parseAssessment } from "@/lib/webhooks";

// The Capacity Assessment at /assessment sends each result here:
//   POST /lounge/api/assessment
//   Authorization: Bearer <ASSESSMENT_WEBHOOK_SECRET>
//   { "email": "...", "taken_at": "2026-12-04T15:00:00Z", "scores": { "energy": 12, ... }, "answers": [...], "reflection": "..." }
// Results attach to her by email. If she hasn't enrolled yet, they wait and attach when she does.
export async function POST(request: Request) {
  // The open preview holds only sample women and anyone can look around it, so nothing real goes in.
  if (env.demo) return new Response("The Lounge isn't connected to its database yet", { status: 503 });
  const secret = env.assessmentSecret;
  if (!secret) return new Response("Not configured", { status: 503 });
  const auth = request.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });

  const body = await request.json().catch(() => null);
  const a = parseAssessment(body);
  if (!a) return Response.json({ error: "Expected an email and five scores from 5 to 25." }, { status: 422 });

  const takenAt = a.taken_at ? new Date(a.taken_at) : new Date();
  // The same result sent twice is stored once.
  const dupe = await sql`select 1 from assessments where lower(email) = ${a.email} and taken_at = ${takenAt}`;
  if (dupe.length) return Response.json({ ok: true, duplicate: true });

  const [member] = await sql<{ id: string }[]>`select id from members where lower(email) = ${a.email}`;
  await sql`
    insert into assessments (member_id, email, taken_at, source, answers, energy, emotional, decision, leadership, relationship, reflection)
    values (${member?.id ?? null}, ${a.email}, ${takenAt}, 'assessment', ${a.answers === undefined ? null : sql.json(a.answers as never)},
            ${a.scores.energy}, ${a.scores.emotional}, ${a.scores.decision}, ${a.scores.leadership}, ${a.scores.relationship}, ${a.reflection ?? null})`;
  return Response.json({ ok: true, attached: Boolean(member) });
}
