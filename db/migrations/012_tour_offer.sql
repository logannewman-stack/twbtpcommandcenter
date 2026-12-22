-- The tour is offered now, not opened: at her first sign in she is asked whether she'd like it.
-- If she says not now, or closes it before the end, the offer comes back on a later visit, a few
-- days apart and only a few times. tour_seen_at (006) stays as the record of who met the first
-- version of the tour; it no longer decides anything except the wording of the offer.
alter table members add column if not exists tour_taken_at timestamptz;
alter table members add column if not exists tour_asked_at timestamptz;
alter table members add column if not exists tour_asks integer not null default 0;
