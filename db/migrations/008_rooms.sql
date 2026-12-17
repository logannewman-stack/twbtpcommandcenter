-- My Room: a room of her own with Leah. Each woman (and each client) has one. Leah puts whatever she
-- likes in it for her alone: a note, a file, a link or video, something to do or a question to answer.
-- She works in it (answers, uploads her own files, ticks things off, adds her own), and Leah sees it all.
-- Only she and Leah read it: not Leah's team, not the other women.

create table if not exists room_items (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members(id) on delete cascade,  -- whose room this is
  from_leah   boolean not null default true,
  is_task     boolean not null default false,                         -- something for her to do or answer
  title       text not null,
  body        text not null default '',
  link        text,
  file_path   text,
  file_name   text,
  done_at     timestamptz,                                            -- she ticked it off
  read_at     timestamptz,                                            -- the other side has seen it
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists room_items_member on room_items (member_id, created_at desc);

create table if not exists room_replies (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references room_items(id) on delete cascade,
  from_leah   boolean not null default false,
  body        text not null default '',
  file_path   text,
  file_name   text,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists room_replies_item on room_replies (item_id, created_at);
