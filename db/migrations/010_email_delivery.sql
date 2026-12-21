-- What became of each email after Resend accepted it: delivered, bounced, and so on.
-- Filled in by asking Resend about the emails it took (src/lib/email/delivery.ts).
alter table email_log add column if not exists delivery text;
alter table email_log add column if not exists delivery_checked_at timestamptz;
create index if not exists email_log_delivery_pending on email_log (sent_at desc) where provider_id is not null and error is null;
