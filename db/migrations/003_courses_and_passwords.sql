-- Passwords, course clients, and courses.

-- People who take Leah's courses without being in the Owners' Lounge are "client"s. Every Lounge
-- query asks for role = 'member', so clients never appear among the twenty, in Meet the Twenty or in
-- the Lounge's emails.
alter table members drop constraint if exists members_role_check;
alter table members add constraint members_role_check check (role in ('member', 'admin', 'client'));

-- Passwords live in their own table, so a "select * from members" can never carry a hash to a page.
create table member_passwords (
  member_id   uuid primary key references members(id) on delete cascade,
  hash        text not null,
  set_at      timestamptz not null default now()
);

-- "reset": a link to choose a new password (one hour). Invitation links now lead to choosing one too.
alter table login_tokens drop constraint if exists login_tokens_purpose_check;
alter table login_tokens add constraint login_tokens_purpose_check check (purpose in ('sign_in', 'invitation', 'reset'));

-- Wrong passwords, so a guesser is slowed down (see actions/auth.ts).
create table login_failures (
  email  text not null,
  at     timestamptz not null default now()
);
create index login_failures_email on login_failures (email, at desc);

-- Courses ----------------------------------------------------------------------------------------

create table courses (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  subtitle     text not null default '',
  description  text not null default '',
  cover_tone   text not null default 'navy' check (cover_tone in ('navy', 'cream', 'blush', 'gold')),
  cover_path   text,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  levels       text[] not null default '{}',   -- Owners' Lounge levels that have it without being added one by one
  sort         int not null default 100,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table course_lessons (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references courses(id) on delete cascade,
  title       text not null,
  summary     text not null default '',
  body        text not null default '',
  video_url   text,          -- a YouTube, Vimeo, Loom or Wistia link
  video_path  text,          -- or a video file uploaded to private storage
  sort        int not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index course_lessons_course on course_lessons (course_id, sort, created_at);

create table lesson_files (
  id            uuid primary key default gen_random_uuid(),
  lesson_id     uuid not null references course_lessons(id) on delete cascade,
  name          text not null,
  file_path     text not null,
  size_bytes    bigint,
  created_at    timestamptz not null default now()
);
create index lesson_files_lesson on lesson_files (lesson_id, created_at);

-- Who has a course, one by one (course clients, or a Lounge woman given something extra).
create table course_grants (
  course_id   uuid not null references courses(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  granted_at  timestamptz not null default now(),
  primary key (course_id, member_id)
);
create index course_grants_member on course_grants (member_id);

create table lesson_progress (
  member_id     uuid not null references members(id) on delete cascade,
  lesson_id     uuid not null references course_lessons(id) on delete cascade,
  completed_at  timestamptz not null default now(),
  primary key (member_id, lesson_id)
);
create index lesson_progress_lesson on lesson_progress (lesson_id);
