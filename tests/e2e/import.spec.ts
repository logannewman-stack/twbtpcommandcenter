import { expect, test } from "@playwright/test";
import { importMemberList, MEMBER_LIST_SETTING } from "../../src/lib/setup/people-import";
import { SAMPLE_MEMBER_LIST } from "../fixtures/member-list";
import { db } from "./helpers";

const LISTED = ["ada.listwell@example.com", "bea.listmore@example.com"];

test("the deploy brings in Leah's member list once, at each woman's level, and emails nobody", async ({ request }) => {
  const rows = await db<
    { email: string; level: string; role: string; status: string; invited_at: Date | null; true_north: string | null; word: string | null; energy: number | null; relationship: number | null; source: string | null }[]
  >`
    select m.email, m.level, m.role, m.status, m.invited_at, b.true_north, b.word, a.energy, a.relationship, a.source
    from members m
    left join blueprints b on b.member_id = m.id
    left join assessments a on a.member_id = m.id
    where m.email like '%.list%@example.com'
    order by m.email`;
  expect(rows.map((r) => r.email)).toEqual(LISTED);
  expect(rows[0]).toMatchObject({ level: "legacy", role: "member", status: "invited", invited_at: null, true_north: "energy", word: "Enjoy", energy: 13, relationship: 22, source: "leah" });
  expect(rows[1]).toMatchObject({ level: "becoming", true_north: "relationship", word: "Focus", energy: 20 });

  const mail = await db`select 1 from email_log where lower(to_email) like '%.list%@example.com'`;
  expect(mail.length).toBe(0);

  // The status page reports counts, never names or addresses.
  const status = await (await request.get("/lounge/api/status")).text();
  expect(status).toContain("Member list: 2 women came in from it, 1 held back until they're in. Nobody was emailed");
  expect(status).not.toContain("Listwell");

  // The same list again (every deploy) changes nothing.
  expect(await importMemberList(db, SAMPLE_MEMBER_LIST)).toBeNull();

  // A new version adds only who is new.
  const [{ value: original }] = await db<{ value: Record<string, unknown> }[]>`select value from settings where key = ${MEMBER_LIST_SETTING}`;
  const next = `${SAMPLE_MEMBER_LIST}\nDee Listnew\tIn\tThe Concierge Year\tdee.listnew@example.com\tNot yet`;
  try {
    const done = await importMemberList(db, next);
    expect(done).toMatchObject({ added: 1, already: 2, held: 1 });
    const [dee] = await db<{ level: string }[]>`select level from members where email = 'dee.listnew@example.com'`;
    expect(dee.level).toBe("concierge");
  } finally {
    await db`delete from members where email = 'dee.listnew@example.com'`;
    await db`update settings set value = ${db.json(original as never)} where key = ${MEMBER_LIST_SETTING}`;
  }
});

test("every table is closed to Supabase's own web API, while the Lounge still reads and writes", async () => {
  const open = await db<{ relname: string }[]>`
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`;
  expect(open.map((r) => r.relname)).toEqual([]);
  const [{ count }] = await db<{ count: number }[]>`select count(*)::int as count from members`;
  expect(count).toBeGreaterThan(0);
});
