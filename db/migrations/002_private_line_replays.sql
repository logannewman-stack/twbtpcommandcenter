-- The Concierge Year's private line with Leah, session replay links, and a note of when a woman's
-- calendar subscription first fetched her feed (so her first steps can tick themselves off).

create table private_messages (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members(id) on delete cascade,  -- whose line this is
  from_leah   boolean not null default false,
  body        text not null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index private_messages_member on private_messages (member_id, created_at);

alter table months add column replay_link text;
alter table members add column calendar_fetched_at timestamptz;
