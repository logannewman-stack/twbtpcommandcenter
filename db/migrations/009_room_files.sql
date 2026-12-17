-- Files in My Room: several on one thing, and one file Leah shares into several rooms at once
-- (each room gets its own row pointing at the same stored file).

create table if not exists room_files (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references room_items(id) on delete cascade,
  file_path   text not null,
  file_name   text not null,
  size_bytes  bigint,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists room_files_item on room_files (item_id, sort);
create index if not exists room_files_path on room_files (file_path);

-- Anything already added with one file keeps it.
insert into room_files (item_id, file_path, file_name)
  select id, file_path, coalesce(nullif(file_name, ''), 'File') from room_items where file_path is not null;

alter table room_items drop column if exists file_path;
alter table room_items drop column if exists file_name;
