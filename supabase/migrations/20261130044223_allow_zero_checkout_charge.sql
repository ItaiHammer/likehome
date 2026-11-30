-- Free stays need a $0 charge.
begin;
set local lock_timeout = '5s';
alter table public.transactions
  drop constraint if exists transactions_amount_positive,
  drop constraint if exists transactions_amount_valid;
alter table public.transactions
  add constraint transactions_amount_valid
  check (amount > 0 or (transaction_type = 'charge' and amount = 0));
commit;
