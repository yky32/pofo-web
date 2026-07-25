-- MVP2 light branding: optional custom message on share links (email / copy).
-- Idempotent.

alter table public.share_links
  add column if not exists share_message text;
