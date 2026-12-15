# ThePasar API (Rust)

A single Cloudflare Worker (`worker` 0.9) that serves the Long Tail hackathon
API under `/v1`. Handlers live in `src/v1/`; the Durable Object price monitors
live in `src/monitor.rs`.

## Routes

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/health`, `/v1/health` | public |
| POST | `/v1/scan` | public |
| POST | `/v1/demo/history` | public, demo watchlist only |
| GET | `/v1/demo/insights/:address` | public, demo watchlist only |
| POST | `/v1/history` | Privy bearer |
| GET | `/v1/tokens/:address/insights` | Privy bearer |
| POST | `/v1/evaluate` | public |
| POST | `/v1/price/evaluate` | public |
| GET | `/v1/me` | Privy bearer |
| GET/POST | `/v1/addresses` | Privy bearer |
| DELETE | `/v1/addresses/:id` | Privy bearer |
| GET/POST | `/v1/rules` | Privy bearer |
| PUT | `/v1/rules/:id` | Privy bearer |
| DELETE | `/v1/rules/:id` | Privy bearer |
| GET/POST | `/v1/strategy-configs` | Privy bearer |
| DELETE | `/v1/strategy-configs/:id` | Privy bearer |
| POST | `/v1/chart-brief` | Privy bearer |
| GET/POST | `/v1/predictions` | Privy bearer |
| DELETE | `/v1/predictions/:id` | Privy bearer |
| POST | `/v1/decisions` | Privy bearer |
| GET | `/v1/signals` | Privy bearer |
| POST | `/v1/telegram/link` | Privy bearer |
| POST | `/v1/internal/signals` | `x-internal-secret` |
| POST | `/v1/hooks/telegram` | Telegram secret |
| POST | `/v1/monitors` | `x-internal-secret` |
| GET | `/v1/monitors/:id` | `x-internal-secret` |
| DELETE | `/v1/monitors/:id` | `x-internal-secret` |

 `POST /v1/scan` body: `{ "address": "<solana mint>" }`.

 `GET /v1/tokens/:address/insights?timeframe=1m|5m|15m|1h|1d` returns one token's
 market summary, safety card, holders, pools, top traders, trades, tokenized-stock
 identity, and headlines. Sections fail independently into `errors`; `receipts`
 names each section's CoinGecko endpoint and fetch time. Headlines are always the
 latest CoinGecko news, not filtered by the chart timeframe. Responses are cached
 for 60 seconds per address and timeframe; `refresh=1` bypasses the cache. The
 public `/v1/demo/history` and `/v1/demo/insights/:address` routes expose the same
 live data for the three demo mints only.

`POST /v1/strategy-configs` stores a JSON strategy; the `*/5` cron monitor
evaluates the last closed 1h candle and sends Telegram entry/exit alerts.

## Environment

Vars (`wrangler.jsonc`): `COINGECKO_BASE_URL`, `ALLOWED_ORIGIN`,
`PUBLIC_BASE_URL`, `PRIVY_APP_ID`, `PRIVY_JWKS_URL`.

Secrets (`.dev.vars` locally, `wrangler secret put` on deploy):

- `PRIVY_APP_ID` / `PRIVY_JWKS_URL` are public vars set in `wrangler.jsonc`;
  the JWKS endpoint is
  `https://auth.privy.io/api/v1/apps/<app-id>/jwks.json`.
- `COINGECKO_API_KEY` - Pro / Analyst key. Never in a client.
- `INTERNAL_SECRET` - shared by the monitor routes and the webhook.
- `DATABASE_URL` - Neon pooled connection string.
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_WEBHOOK_SECRET`.
- `OPENAI_API_KEY` - optional rationale.

## Migrations

Apply `apps/api/migrations/*.sql` in filename order. `0000_base.sql` creates the
Consumer tables, `0001_predictions.sql` adds predictions, `0002_jev_decisions.sql`
adds JEV columns, `0003_strategy_configs.sql` creates the strategy tables, and
`0004_strategy_configs_user_fk.sql` adds the user cascade foreign key;
`0005_prediction_entry_price.sql` adds the prediction entry price and time.

## Dev and tests

```bash
cargo test -p thepasar-core
cargo test -p thepasar-api
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo build --workspace --target wasm32-unknown-unknown
bunx wrangler dev --ip 0.0.0.0 --port 8787
```

## Deploy

```bash
cd apps/api
bunx wrangler secret put COINGECKO_API_KEY
bunx wrangler secret put INTERNAL_SECRET
bunx wrangler deploy
```

The Worker build runs `cargo install -q worker-build@^0.9 && worker-build
--release` via `wrangler.jsonc`.
