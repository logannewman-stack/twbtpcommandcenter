-- This Week from Leah: one short note for each Monday of the year, kept beside the question of the
-- week the table already held (`body`). One row a week, so a question is never posted twice.
alter table weekly_questions
  add column if not exists title           text,
  add column if not exists note            text,        -- her note for the week
  add column if not exists one_thing       text,        -- one thing to try, if she'd like
  add column if not exists line            text,        -- the line at the foot of the card, and in the Friday summary
  add column if not exists session         text,        -- a gathering that week that is not one of the twelve sessions
  add column if not exists month           smallint check (month between 1 and 12),
  add column if not exists theme           text,
  add column if not exists season          text,
  add column if not exists book            text,
  add column if not exists blueprint_pages text,
  add column if not exists edited_at       timestamptz, -- set when Leah changes a week by hand; loading the file again leaves it alone
  add column if not exists updated_at      timestamptz not null default now();
