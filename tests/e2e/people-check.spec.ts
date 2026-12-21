import { expect, test } from "@playwright/test";
import { DELIVERY_SETTING, deliveryReadable, refreshDelivery } from "../../src/lib/email/delivery";
import { checkPeople, peopleRows } from "../../src/lib/setup/people-check";
import { db } from "./helpers";

const TO = "delivery.check@example.com";
const ok = (last_event: string) => ({ status: 200, json: async () => ({ last_event }) });

test.afterEach(async () => {
  await db`delete from email_log where to_email = ${TO}`;
  await db`delete from settings where key = ${DELIVERY_SETTING}`;
});

test("the Lounge asks Resend what became of each email and writes it down", async () => {
  await db`
    insert into email_log (kind, to_email, subject, provider_id, sent_at) values
      ('invitation', ${TO}, 'Welcome', 'id-delivered', now() - interval '3 minutes'),
      ('invitation', ${TO}, 'Welcome', 'id-bounced', now() - interval '2 minutes'),
      ('friday_summary', ${TO}, 'This week', 'id-sent', now() - interval '1 minute'),
      ('invitation', ${TO}, 'Welcome', 'id-gone', now() - interval '5 minutes')`;
  // One that never left, and one from long ago: neither is asked about.
  await db`insert into email_log (kind, to_email, subject, error) values ('invitation', ${TO}, 'Welcome', 'refused')`;
  await db`insert into email_log (kind, to_email, subject, provider_id, sent_at) values ('invitation', ${TO}, 'Welcome', 'id-old', now() - interval '45 days')`;

  const asked: string[] = [];
  const answers: Record<string, { status: number; json: () => Promise<unknown> }> = {
    "id-delivered": ok("opened"),
    "id-bounced": ok("bounced"),
    "id-sent": ok("sent"),
    "id-gone": { status: 404, json: async () => ({}) },
  };
  const fetcher = async (url: string, init: { headers: Record<string, string> }) => {
    expect(init.headers.Authorization).toBe("Bearer test-key");
    const id = url.split("/").pop()!;
    asked.push(id);
    return answers[id];
  };
  const first = await refreshDelivery(db, "test-key", { gapMs: 0, fetcher });
  expect(first).toEqual({ checked: 4, readable: true });
  // Invitations come first, newest first.
  expect(asked).toEqual(["id-bounced", "id-delivered", "id-gone", "id-sent"]);
  const rows = await db<{ provider_id: string | null; delivery: string | null }[]>`
    select provider_id, delivery from email_log where to_email = ${TO} and provider_id is not null order by provider_id`;
  expect(Object.fromEntries(rows.map((r) => [r.provider_id, r.delivery]))).toEqual({
    "id-bounced": "bounced",
    "id-delivered": "delivered",
    "id-gone": null,
    "id-old": null,
    "id-sent": "on_its_way",
  });
  expect((await deliveryReadable(db))?.readable).toBe(true);

  // Asked again straight away, nothing is looked up twice: what is settled stays settled, and one
  // still on its way waits a little before the next look.
  asked.length = 0;
  expect((await refreshDelivery(db, "test-key", { gapMs: 0, fetcher })).checked).toBe(0);
  expect(asked).toEqual([]);

  // Later, the one on its way is asked about again and has arrived.
  await db`update email_log set delivery_checked_at = now() - interval '10 minutes' where provider_id = 'id-sent'`;
  answers["id-sent"] = ok("delivered");
  expect((await refreshDelivery(db, "test-key", { gapMs: 0, fetcher })).checked).toBe(1);
  const [sent] = await db<{ delivery: string }[]>`select delivery from email_log where provider_id = 'id-sent'`;
  expect(sent.delivery).toBe("delivered");
});

test("a key that can only send is noticed, and said plainly on the status page", async ({ request }) => {
  await db`insert into email_log (kind, to_email, subject, provider_id) values ('invitation', ${TO}, 'Welcome', 'id-locked')`;
  const locked = await refreshDelivery(db, "sending-only", {
    gapMs: 0,
    fetcher: async () => ({ status: 401, json: async () => ({ name: "restricted_api_key" }) }),
  });
  expect(locked).toEqual({ checked: 0, readable: false, reason: "sending only key" });
  const [row] = await db<{ delivery: string | null }[]>`select delivery from email_log where provider_id = 'id-locked'`;
  expect(row.delivery).toBeNull();
  expect(await deliveryReadable(db)).toMatchObject({ readable: false, reason: "sending only key" });
  expect(await refreshDelivery(db, null)).toEqual({ checked: 0, readable: false, reason: "no key" });
});

test("the status page counts the invitations and anyone in twice, with no names", async ({ request }) => {
  const before = await (await request.get("/lounge/api/status")).text();
  expect(before).toMatch(/Invitations: \d+ people in all \(\d+ in the Lounge, \d+ outside it\)\./);
  expect(before).toContain("Anyone in twice: Nobody is in twice.");

  // The same woman added a second time under another email shows as a count, never a name.
  const [first] = await db<{ id: string; first_name: string; last_name: string }[]>`
    select id, first_name, last_name from members where role = 'member' and last_name <> '' order by created_at limit 1`;
  const [twin] = await db<{ id: string }[]>`
    insert into members (first_name, last_name, email, level, role) values (${first.first_name}, ${first.last_name}, 'second.address@example.org', 'becoming', 'client')
    returning id`;
  try {
    const check = checkPeople(await peopleRows(db));
    expect(check.doubles).toHaveLength(1);
    expect([...check.doubles[0].ids].sort()).toEqual([first.id, twin.id].sort());
    const after = await (await request.get("/lounge/api/status")).text();
    expect(after).toContain("[look]    Anyone in twice: 1 person looks to be in twice (2 records).");
    expect(after).not.toContain(first.last_name);
    expect(after).not.toContain("second.address");
  } finally {
    await db`delete from members where id = ${twin.id}`;
  }
});
