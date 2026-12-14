# Pasar Watch (web)

Consumer web app for ThePasar's Long Tail submission.

## Run

```bash
bun install
bun run dev
```

Set `VITE_PRIVY_APP_ID` and `VITE_APP_API_URL` in `.env` (see `.env.example`).
The API base URL points at the Rust Worker (`apps/api`), for example
`http://localhost:8787`.

## What works

- Privy sign-in (email or wallet).
- Read-only **View demo** with a preloaded watchlist, chart, insights, signals,
  predictions, and saved strategy.
- Token scan via `POST /v1/scan` (the Rust Worker): verdict, reasons, liquidity,
  holders, authorities, evidence hash.
- Watchlist, watch rules, saved JSON strategies with backtests, chart bands,
  signals, Manage, and Telegram link screens against `/v1/me`, `/v1/addresses`,
  `/v1/rules`, `/v1/strategy-configs`, `/v1/signals`, and `/v1/telegram/link`.

The Rust Worker serves the full Consumer surface: `/v1/me`, `/v1/addresses`,
`/v1/rules`, `/v1/strategy-configs`, `/v1/signals`, `/v1/telegram/link`, and
`/v1/scan`.

## Checks

```bash
bun run typecheck
bun run test
bun run build
```
