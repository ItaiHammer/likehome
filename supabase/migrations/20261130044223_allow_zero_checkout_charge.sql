-- Fully point-funded checkout intentionally records a completed zero-dollar charge.
-- Verified in the shared project through Zen on November 29, 2026.
-- Repeatable because the dashboard fix may already be installed before migration history catches up.
-- Premiums/refunds remain positive; no RLS, grants, functions, or payment logic change.
begin;
set local lock_timeout = '5s';
alter table public.transactions
  drop constraint if exists transactions_amount_positive,
  drop constraint if exists transactions_amount_valid;
alter table public.transactions
  add constraint transactions_amount_valid
  check (amount > 0 or (transaction_type = 'charge' and amount = 0));
commit;
