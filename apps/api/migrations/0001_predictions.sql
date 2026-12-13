create table if not exists predictions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  address text not null,
  direction text not null check (direction in ('up', 'down')),
  target_price numeric not null check (target_price > 0),
  horizon_hours integer not null check (horizon_hours in (24, 168, 720)),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists predictions_user_created_idx
  on predictions (user_id, created_at desc);
