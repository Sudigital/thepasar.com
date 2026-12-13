-- Base Consumer tables. Applied before 0001_predictions.sql.
create table if not exists users (
  id text primary key,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists watch_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  address text not null,
  label text,
  created_at timestamptz not null default now(),
  unique (user_id, address)
);

create table if not exists watch_rules (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  address text not null,
  conditions jsonb not null,
  interval_secs integer not null,
  telegram_enabled boolean not null default true,
  active boolean not null default true,
  monitor_id text not null unique,
  next_check_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists signals (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id) on delete cascade,
  rule_id uuid references watch_rules(id) on delete set null,
  address text not null,
  snapshot jsonb not null,
  verdict text not null,
  reasons jsonb not null default '[]'::jsonb,
  rationale text,
  created_at timestamptz not null default now()
);

create index if not exists signals_user_created_idx
  on signals (user_id, created_at desc);

create table if not exists telegram_links (
  user_id text primary key references users(id) on delete cascade,
  code text not null unique,
  chat_id text,
  linked_at timestamptz
);
