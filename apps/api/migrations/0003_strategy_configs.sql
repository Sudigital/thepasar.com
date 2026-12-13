CREATE TABLE IF NOT EXISTS strategy_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  addresses JSONB NOT NULL,
  config JSONB NOT NULL,
  interval_secs INT NOT NULL DEFAULT 300,
  telegram_enabled BOOLEAN NOT NULL DEFAULT true,
  results JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS strategy_configs_due_idx
  ON strategy_configs (last_checked_at, interval_secs);

CREATE TABLE IF NOT EXISTS strategy_states (
  strategy_id UUID NOT NULL REFERENCES strategy_configs(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  in_position BOOLEAN NOT NULL DEFAULT false,
  entry_price DOUBLE PRECISION,
  entry_at TIMESTAMPTZ,
  stop_price DOUBLE PRECISION,
  last_signal BOOLEAN NOT NULL DEFAULT false,
  last_checked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (strategy_id, address)
);
