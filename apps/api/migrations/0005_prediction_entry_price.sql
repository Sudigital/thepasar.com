alter table predictions
  add column if not exists entry_price numeric;

alter table predictions
  add column if not exists entry_at timestamptz;

alter table predictions
  add constraint predictions_entry_price_positive
  check (entry_price is null or entry_price > 0);
