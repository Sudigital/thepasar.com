# ADR 0006 - Client-side deterministic forecasts

Status: Accepted
Date: 2026-12-14

## Context

Pasar Watch already draws multi-token OHLCV from `POST /v1/history`, and the
Long Tail source requires predictions whose numbers trace to CoinGecko rather
than a black box. The watch chart must switch model, timeframe, and horizon
without a round trip, and the user must be able to read the math behind every
forecast. The Rust Worker already owns scheduled strategy evaluation, but it
does not return forecast data.

## Decision

The four forecast models (Monte Carlo GBM, ATR cone, Markov regime, and
Ornstein-Uhlenbeck reversion) run in `apps/web/src/lib/prediction.ts` on the
same candle points the chart already holds. Each run is deterministic: the
Monte Carlo generator is seeded from the token address, the last closed candle
time, and the model id, so a rerender never produces a different cone. Forecasts
are display-only and are never persisted.

The Rust Worker keeps evaluating live strategy alerts and returns pool age and
the 24h buy ratio in the history response, so the forecast and strategy inputs
are the same data the chart shows.

## Alternatives

- A server forecast endpoint: rejected. It adds a second engine, request
  latency, and Worker CPU for a view that already has the candles locally.
- Stored forecasts: rejected. A saved cone goes stale the moment the next
  candle closes, and it would need a new table and expiry policy.
- An LLM or black-box model: rejected. The hackathon requires numbers that
  trace to CoinGecko, and the chart must explain each projection.

## Consequences

- No new API surface or schema; model and horizon switches are instant.
- Forecast history is not queryable, and the mobile app cannot reuse the
  overlay until the module is ported.
- The browser pays the simulation cost (500 paths by default); callers must
  keep the horizon and path count bounded.
- A model change is a display change only; it never alters live alerts.
