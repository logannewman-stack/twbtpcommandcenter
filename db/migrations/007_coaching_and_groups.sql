-- One on one coaching, and groups with their own Table.

-- Anyone Leah coaches one on one (a course client, or a Lounge woman at any level) gets a private
-- line with her, the same line The Concierge Year has.
alter table members add column if not exists coaching boolean not null default false;

-- A group is a small circle Leah runs (a mastermind, a cohort) with its own Table. Its posts live in
-- their own tables, apart from the Lounge's, so nothing written in a group can reach a Lounge page,
-- a Lounge email or another group.
create table if not exists coaching_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  about       text not null default '',
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists coaching_group_members (
  group_id    uuid not null references coaching_groups(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  added_at    timestamptz not null default now(),
  seen_at     timestamptz,                             -- for the "new" count beside the group's name
  primary key (group_id, member_id)
);
create index if not exists coaching_group_members_member on coaching_group_members (member_id);

create table if not exists group_posts (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references coaching_groups(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists group_posts_group on group_posts (group_id, created_at desc);

create table if not exists group_replies (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references group_posts(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists group_replies_post on group_replies (post_id, created_at);
