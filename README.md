# ThePasar — edge price rules

Monorepo for a CoinGecko price-rule service:

- **`apps/api`** — Rust Cloudflare Worker (`worker` 0.9), HTTP API, CoinGecko client with retries, and a per-monitor Durable Object.
- **`crates/core`** — pure Rust domain logic: JSON Logic subset, CoinGecko snapshot normalization, monitor validation/state. Native-testable and wasm-safe.
- **`apps/web`** — React 19 + Vite 8 + Tailwind 4 + shadcn/ui, tested with Vitest.

```mermaid
flowchart LR
  Web[React app] -->|POST /api/price/evaluate| API[Rust Worker]
  API -->|fetch + retry| CG[CoinGecko]
  API -->|create/get/stop| DO[PriceMonitor DO]
  DO -->|alarm wakes| CG
  DO -->|rule TRUE| Hook[Optional webhook]
```

## Quickstart

```bash
bun install
rustup target add wasm32-unknown-unknown

bun run test          # Rust core tests + Vitest
bun run check         # cargo check (wasm32) + tsc
bun run dev:web       # Vite on :5173, proxies /api to :8787
bun run dev:api       # wrangler dev on :8787 (first run installs worker-build)
```

`bun run dev:api` requires a Cloudflare account only for deploy; local `wrangler dev` works offline for the API shell but CoinGecko calls need network.

Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars` to add a CoinGecko Demo key. Deploy:

```bash
cd apps/api
bunx wrangler deploy
```

Before deploying the frontend, point `ALLOWED_ORIGIN` in `wrangler.jsonc` at its origin (or `*` for a public demo), and set `VITE_API_BASE_URL` in `apps/web/.env`, then `bun run build:web`.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness |
| `POST` | `/api/evaluate` | Evaluate `{ rule, data }` without network |
| `POST` | `/api/price/evaluate` | Fetch `{ asset, currency?, rule }` from CoinGecko and evaluate |
| `POST` | `/api/monitors` | Create a monitor from `{ asset, currency, rule, interval_secs?, max_checks?, webhook_url?, expires_at? }` |
| `GET` | `/api/monitors/:id` | Read monitor state and last snapshot |
| `DELETE` | `/api/monitors/:id` | Stop a monitor |

Example:

```bash
curl -s localhost:8787/api/price/evaluate \
  -H 'content-type: application/json' \
  -d '{
    "asset": "bitcoin",
    "currency": "usd",
    "rule": { "and": [
      { "<": [{ "var": "price" }, 150] },
      { "<=": [{ "var": "change_24h" }, -5] }
    ] }
  }'
```

The normalized snapshot passed to rules:

```json
{
  "asset": "bitcoin",
  "currency": "usd",
  "price": 145,
  "change_24h": -6.2,
  "market_cap": 2800000000000,
  "volume_24h": 41000000000,
  "updated_at": 1760000000
}
```

### Rule language

A compact JSON Logic subset implemented in `crates/core/src/rules.rs`:

`var`, `and`/`all`, `or`/`any`, `!`/`not`, `==`, `!=`, `>`, `>=`, `<`, `<=`,
`in`, `between`, `if`, `exists`, `missing`.

`{"var": "path.to.value"}` resolves dotted object paths and numeric array indexes;
`{"var": ["missing", 0]}` supplies a default. Validation runs statically, so a
bad branch is rejected even when evaluation would short-circuit it. Rules are
depth-limited to 32 levels.

## Why Durable Objects instead of Workflows

Cloudflare Workflows are defined by exporting a `WorkflowEntrypoint` class from a
JavaScript Worker. `workers-rs` does not expose that binding
([#663](https://github.com/cloudflare/workers-rs/issues/663),
[#918](https://github.com/cloudflare/workers-rs/issues/918)). The monitor here
uses the Rust-native equivalent: one `PriceMonitor` Durable Object per monitor,
with `alarm()` scheduling the next check and returning control, so idle monitors
bill no compute. `interval_secs` is clamped to 60–86400 to respect CoinGecko's
free-tier rate limits.

## Why not embed ZEN Engine

`zen-engine` 2.x depends on `rquickjs` and SWC (native/C builds) and is not a good
fit for a `wasm32-unknown-unknown` Worker bundle. The engine boundary is small
(`evaluate` / `validate` over `serde_json::Value`), so it can be swapped for a
ZEN WASM binding in a separate JS worker later without touching the API surface
or the monitor state machine.

## Tests

```bash
cargo test -p thepasar-core   # rules, snapshots, monitor validation
cd apps/web && bun run test   # component behavior with mocked fetch
cargo check --workspace --target wasm32-unknown-unknown
```
