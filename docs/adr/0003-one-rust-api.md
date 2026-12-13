# ADR 0003 - One Rust API Worker

Status: Accepted
Date: 2026-12-13

## Context

ADR 0001 split the backend into a Rust Durable Object Worker for CoinGecko and
price rules plus a TypeScript Worker for Privy, Neon, Telegram, and OpenAI. That
split cost two deployments, two env sets, and a proxy between them. The
product owner requires `apps/api` to be Rust only and to own the versioned API.

## Decision

`apps/api` is one Rust Cloudflare Worker. All public handlers live under
`apps/api/src/v1/` and are mounted at `/v1`:

- `/v1/health`
- `/v1/scan` - Solana token facts and the ThePasar safety card
- `/v1/evaluate`, `/v1/price/evaluate`
- `/v1/monitors`, `/v1/monitors/:id` - Durable Object price monitors

`crates/core` holds the pure domain logic (rules, market parsing, safety). The
web and mobile are TypeScript clients. The TS BFF (`apps/app-api`) is removed.

## Alternatives

- Keep the TS BFF and add routes to the Rust Worker: rejected, two APIs.
- Move the entire product to TypeScript: rejected, the owner requires Rust.
- Keep the Rust Worker as a data service behind a TS API: rejected, same split.

## Consequences

- One API deployable and one env file.
- The Consumer account/watchlist/rules/signals/Telegram routes must be
  implemented in Rust (or the web narrowed) before those screens work.
- The Rust Worker uses the CoinGecko key server-side and the internal secret for
  monitor routes; the browser and mobile never hold secrets.
