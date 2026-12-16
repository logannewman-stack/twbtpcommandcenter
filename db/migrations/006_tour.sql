-- The walkthrough: a short tour of each room, offered once on her first visit and anytime after
-- from Get to Know Me or My Account. Null until she finishes or sets it aside.
alter table members add column if not exists tour_seen_at timestamptz;
