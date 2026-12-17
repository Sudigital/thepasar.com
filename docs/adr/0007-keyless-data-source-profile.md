# Keyless data-source profile for the API

- **Status:** Accepted
- **Date:** 2026-12-16
- **Ticket:** PASAR-40

## Context

The API reads Solana token data through `apps/api/src/coingecko.rs` (`PriceClient`), which talks to the CoinGecko Pro onchain API (`pro-api.coingecko.com`) and sends `x-cg-pro-api-key`. The key is a hackathon credential. Without it every scan, chart, alert and dossier fails upstream (`ApiError::upstream`), so the product only runs with a paid key.

The verdict engine already tolerates a missing field: `crates/core/src/safety.rs` treats `gt_score: None` as "The GT score is unavailable." rather than zero. The gap is a data source that fills the same `TokenFacts` without a key.

Probed against the live endpoints (2026-12-16):

| Daily call | GeckoTerminal public API (`api.geckoterminal.com/api/v2`, no key) |
|---|---|
| `networks/solana/tokens/{addr}/info` | 200, same attributes as CoinGecko's onchain `/info` (name, symbol, `gt_score`, authorities, holders, developer %) |
| `networks/solana/tokens/{addr}/pools` | 200, same pool shape |
| `networks/solana/tokens/{addr}/top_holders` | 404 |
| `networks/solana/pools/{pool}/ohlcv/{tf}` | 200 when given the real pool address (the `pools` response names it) |
| `networks/solana/trending_pools` | 200 |
| `simple/price?ids=bitcoin` | 404 — CoinGecko ids are not served here |

Rate limit on the public API is roughly 30 requests/min and returns `429`; the client's existing retry/backoff covers it if the cache is kept in front (the API already caches facts, history, pool and quote in module state).

## Decision

Add a keyless mode to the existing client behind `THEPASAR_DATA_SOURCE` (default `coingecko`):

- `THEPASAR_DATA_SOURCE=coingecko` (default) is unchanged: `pro-api.coingecko.com` + key. The hackathon listing requires CoinGecko data, so it stays the default and is never auto-disabled.
- `THEPASAR_DATA_SOURCE=free` points the same `PriceClient` at `https://api.geckoterminal.com/api/v2` with no key header. Because the shapes match, `parse_token_facts`, `parse_ohlcv`, `best_pool` and the caching layer are reused unchanged.
- The one missing field, top-10 holder concentration excluding LP (`top10_excluding_lp`), is filled from a Solana JSON-RPC `getTokenLargestAccounts` call plus `getTokenSupply`; accounts belonging to the token's known pool vaults are excluded. Precision is lower than CoinGecko's holder feed and the response records the source.
- Solana addresses are the only identifier the free profile accepts; a non-Solana asset (`bitcoin`) returns a clear upstream error naming the limitation.
- Receipts name the host actually called, so the evidence hash and the receipt trail stay truthful.
- No new vendor is introduced as a required dependency. DexScreener (`api.dexscreener.com/latest/dex/tokens/{addr}`, keyless) is only a documented optional cross-check for price/liquidity, not on the critical path.

## Alternatives

- **Rewriting callers behind a new `DataSource` trait.** Rejected for now: all callers (`scan`, `evaluate`, `insights`, `history`, `alerts`, `recommend`, `brief`) already go through one `PriceClient`, and the schema is shared; a trait would add indirection without removing a branch. If a second *schema* (not just a host/key) appears, split then.
- **DexScreener as primary.** Rejected: it gives pairs and prices but no `gt_score`, no authorities, no pool age in the same shape, so the verdict would lose fields the paid path has.
- **Making the free source automatic when the key is absent.** Rejected: a production deployment with a misconfigured key would silently change the source behind the evidence hash. Opt-in by env only.
- **Dropping `gt_score` from the verdict entirely.** Rejected: the paid path produces it and the margins card already handles absence per-token.

## Consequences

- A self-hosted Pasar needs no CoinGecko key: `THEPASAR_DATA_SOURCE=free` + optional `SOLANA_RPC_URL`.
- The free profile is rate-limited (~30 req/min) and depends on the in-process caches working; a cold start on a hot path can hit `429` and surface an upstream error.
- Top-10 holder concentration on the free profile is computed client-side from RPC and differs from CoinGecko's published number; the evidence receipt says which source produced it.
- CoinGecko ids (`bitcoin`, `ethereum`) only work on the default profile. The web app's non-Solana sections keep the paid path.
- Adding wallet sign-in on mobile (ADR on the PASAR-36 branch) must not be renumbered by this one: on `dev` the next number is 0007; if the mobile branch lands first, this becomes 0008 at merge.
