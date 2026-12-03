-- The Owners' Lounge: initial schema.
-- Plain Postgres (works on Supabase). All access goes through the server; the browser never talks
-- to the database directly, so privacy rules (anonymous posts, private notes) are enforced in
-- src/lib and never depend on client code.

create extension if not exists pgcrypto;

-- People ---------------------------------------------------------------------------------------

create table members (
  id              uuid primary key default gen_random_uuid(),
  honorific       text not null default '',               -- "Dr." shown before her name on her own card
  first_name      text not null,
  last_name       text not null default '',
  email           text not null,
  photo_path      text,
  level           text not null default 'becoming' check (level in ('becoming', 'legacy', 'concierge')),
  payment_plan    text not null default 'full' check (payment_plan in ('full', '3', '6', '12')),
  status          text not null default 'invited' check (status in ('invited', 'active', 'paused', 'alumna')),
  role            text not null default 'member' check (role in ('member', 'admin')),
  time_zone       text not null default 'America/Chicago',
  joined_at       timestamptz not null default now(),
  last_seen_at    timestamptz,
  library_seen_at timestamptz,                             -- for the gold "new since your last visit" dot
  calendar_token  text not null unique default encode(gen_random_bytes(24), 'hex'),
  guide_dismissed boolean not null default false,          -- first visit guide (three cards)
  retake_reminder boolean not null default false,          -- "Remind me in April"
  checkout_ref    text unique,                             -- payment provider reference, for idempotency
  invited_at      timestamptz,
  created_at      timestamptz not null default now()
);
create unique index members_email_key on members (lower(email));

create table login_tokens (
  token_hash  text primary key,
  member_id   uuid not null references members(id) on delete cascade,
  purpose     text not null default 'sign_in' check (purpose in ('sign_in', 'invitation')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index login_tokens_member on login_tokens (member_id);

create table sessions (
  id_hash      text primary key,
  member_id    uuid not null references members(id) on delete cascade,
  expires_at   timestamptz not null,
  created_at   timestamptz not null default now()
);
create index sessions_member on sessions (member_id);

-- Assessment and Blueprint -----------------------------------------------------------------------

create table assessments (
  id            uuid primary key default gen_random_uuid(),
  member_id     uuid references members(id) on delete cascade,  -- null until a member with this email exists
  email         text not null,
  taken_at      timestamptz not null default now(),
  version       text not null default '2027',
  source        text not null default 'assessment' check (source in ('assessment', 'leah')),
  answers       jsonb,                                          -- the 25 answers
  energy        int not null check (energy between 5 and 25),
  emotional     int not null check (emotional between 5 and 25),
  decision      int not null check (decision between 5 and 25),
  leadership    int not null check (leadership between 5 and 25),
  relationship  int not null check (relationship between 5 and 25),
  reflection    text,
  created_at    timestamptz not null default now()
);
create index assessments_member on assessments (member_id, taken_at);
create index assessments_email on assessments (lower(email));

create table blueprints (
  member_id     uuid primary key references members(id) on delete cascade,
  pdf_path      text,
  statement     text,
  true_north    text check (true_north in ('energy', 'emotional', 'decision', 'leadership', 'relationship')),
  true_north_line text,
  uploaded_at   timestamptz,
  updated_at    timestamptz not null default now()
);

create table notes (
  id                uuid primary key default gen_random_uuid(),
  member_id         uuid not null references members(id) on delete cascade,
  month             int not null check (month between 1 and 12),
  body              text not null default '',
  shared_with_leah  boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index notes_member on notes (member_id, month);

-- Program content --------------------------------------------------------------------------------

create table months (
  month           int primary key check (month between 1 and 12),
  theme           text not null,          -- "Energy"
  theme_title     text not null,          -- "Energy: Having Something Left for Yourself"
  one_line        text not null default '',
  session_at      timestamptz not null,
  session_minutes int not null default 90,
  join_link       text,
  blueprint_pages jsonb not null default '[]'::jsonb,   -- [{ "title": "...", "page": 19 }]
  book            text,
  book_author     text,
  bonus_book      text,
  leah_note       text,
  updated_at      timestamptz not null default now()
);

create table settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

create table library_items (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,
  title           text not null,
  description     text not null default '',
  group_key       text not null check (group_key in ('made_for_you', 'for_you', 'relationships', 'practice')),
  levels          text[] not null default array['becoming', 'legacy', 'concierge'],
  file_path       text,
  link_url        text,
  cover_tone      text not null default 'cream' check (cover_tone in ('navy', 'cream', 'blush', 'gold')),
  featured_months int[] not null default '{}',
  sort            int not null default 100,
  hidden          boolean not null default false,
  added_at        timestamptz not null default now()
);

create table one_things (
  member_id  uuid not null references members(id) on delete cascade,
  month      int not null check (month between 1 and 12),
  choice     text not null check (choice in ('strong15', 'joy', 'book', 'huddle')),
  updated_at timestamptz not null default now(),
  primary key (member_id, month)
);

create table weekly_questions (
  id         uuid primary key default gen_random_uuid(),
  week_of    date not null unique,     -- the Monday of that week
  body       text not null,
  created_at timestamptz not null default now()
);

-- Community --------------------------------------------------------------------------------------

create table posts (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members(id) on delete cascade,
  room        text not null check (room in ('ask', 'wins', 'solutions', 'life', 'heart', 'pier')),
  body        text not null,
  photo_path  text,
  anonymous   boolean not null default false,
  pinned      boolean not null default false,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index posts_room on posts (room, created_at desc);

create table replies (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references posts(id) on delete cascade,
  member_id   uuid not null references members(id) on delete cascade,
  body        text not null,
  hidden      boolean not null default false,
  alerted_at  timestamptz,                      -- when the post's author was told about this reply
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index replies_post on replies (post_id, created_at);

create table wall_items (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members(id) on delete cascade,
  kind        text not null check (kind in ('vision', 'gratitude', 'progress')),
  photo_path  text,
  body        text,
  word        text,                              -- word for the year (vision boards)
  capacity    text check (capacity in ('energy', 'emotional', 'decision', 'leadership', 'relationship')),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index wall_items_kind on wall_items (kind, created_at desc);

create table reactions (
  id           uuid primary key default gen_random_uuid(),
  target_type  text not null check (target_type in ('post', 'reply', 'wall')),
  target_id    uuid not null,
  member_id    uuid not null references members(id) on delete cascade,
  kind         text not null,
  created_at   timestamptz not null default now(),
  unique (target_type, target_id, member_id)
);
create index reactions_target on reactions (target_type, target_id);

create table book_club (
  member_id     uuid not null references members(id) on delete cascade,
  month         int not null check (month between 1 and 12),
  opted_in      boolean not null default false,
  one_action    text,
  told_someone  boolean not null default false,
  share_action  boolean not null default true,
  updated_at    timestamptz not null default now(),
  primary key (member_id, month)
);

create table profiles (
  member_id               uuid primary key references members(id) on delete cascade,
  city                    text,
  state                   text,                 -- two letter code
  practice                text,
  birthday_month          int check (birthday_month between 1 and 12),
  birthday_day            int check (birthday_day between 1 and 31),
  birthday_year           int,
  years_in_dentistry      int check (years_in_dentistry between 0 and 70),
  kids_count              int check (kids_count between 0 and 20),
  kids_names              text,
  pets                    text,
  candy                   text,
  favorite_color          text,
  favorite_movie          text,
  coffee_order            text,
  song                    text,
  perfect_saturday        text,
  vacation_spot           text,
  surprising_fact         text,
  enneagram               text check (enneagram in ('1','2','3','4','5','6','7','8','9','not_sure')),
  human_design            text,
  love_language           text,
  recharge                text,
  why_dentistry           text,
  why_dentistry_themes    text[] not null default '{}',
  hardest_part            text,
  hardest_part_anonymous  boolean not null default true,
  ask_me_about            text,
  book_that_changed       text,
  best_advice             text,
  hope_this_year          text,
  -- Becoming Scent intake (Leadership Legacy and Concierge Year). Leah only.
  scent_preferences       text,
  delivery_address        text,
  updated_at              timestamptz not null default now()
);

create table buddies (
  season     int not null check (season between 1 and 4),
  group_no   int not null,
  member_id  uuid not null references members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (season, member_id)
);

create table buddy_messages (
  id           uuid primary key default gen_random_uuid(),
  from_member  uuid not null references members(id) on delete cascade,
  to_member    uuid not null references members(id) on delete cascade,
  body         text not null,
  created_at   timestamptz not null default now()
);
create index buddy_messages_to on buddy_messages (to_member, created_at desc);

-- Notifications ----------------------------------------------------------------------------------

create table notification_settings (
  member_id         uuid primary key references members(id) on delete cascade,
  friday_summary    boolean not null default true,
  session_reminder  boolean not null default true,
  replies           boolean not null default true,
  buddy             boolean not null default true,
  blueprint         boolean not null default true,
  quiet_until       timestamptz,
  updated_at        timestamptz not null default now()
);

create table summary_notes (
  week_of     date primary key,       -- the Friday the summary goes out
  body        text not null,
  updated_at  timestamptz not null default now()
);

create table email_log (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid references members(id) on delete set null,
  kind         text not null,
  to_email     text not null,
  subject      text not null,
  dedupe_key   text unique,              -- e.g. "friday:2027-02-19:<member>" so a cron rerun never double sends
  provider_id  text,
  error        text,
  sent_at      timestamptz not null default now()
);
create index email_log_member on email_log (member_id, kind, sent_at desc);
