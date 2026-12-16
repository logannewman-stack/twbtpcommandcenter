-- Leah's team: people who help run the Lounge (Leah's Desk, Courses, People and invitations) without
-- reading what the women address to Leah herself: the Concierge private lines, notes shared with
-- Leah, and the names on posts made without a name. Team accounts are admins with team = true.
alter table members add column if not exists team boolean not null default false;
