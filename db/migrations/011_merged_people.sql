-- When one woman was entered twice (two emails), her two records are brought together into one.
-- The record that goes is written down here first, as it stood, so nothing is lost for good.

create table if not exists merged_people (
  id          uuid primary key default gen_random_uuid(),
  kept_id     uuid not null references members(id) on delete cascade,
  removed     jsonb not null,                                   -- the record that was removed, with her Blueprint and profile
  moved       jsonb not null default '{}',                      -- how much came over, by table
  merged_by   uuid references members(id) on delete set null,   -- null when the deploy did it
  merged_at   timestamptz not null default now()
);
create index if not exists merged_people_kept on merged_people (kept_id);
