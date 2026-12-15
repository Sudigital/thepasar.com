# ThePasar - Pasar Watch + Pasar Scan

Two Long Tail submissions: **Pasar Watch** (web + Rust API, `apps/web` +
`apps/api`) and **Pasar Scan** (Seeker, `apps/mobile`).

- **Pasar Watch** (Trading & Financial Markets) - `apps/web`: Privy sign-in, a **Radar** for
  trending and searched Solana tokens, an **Add token** dialog
  (AI-ranked + CoinGecko top **Recommended** list and **Custom mint** paste for
  any Solana mint), Solana token scan, a multi-address watchlist, watch rules,
  saved JSON strategies with backtests, token-scoped Strategy/Prediction tabs
  in the evidence dossier, signals, and Telegram delivery.
- **Pasar Scan** (Seeker) - `apps/mobile`: native Android scan, safety card, and
  an on-chain memo seal through the Mobile Wallet Adapter.

## Live

- API: https://api.thepasar.com (`/v1/health`, `/v1/scan`, `/v1/monitors`)
- Web: https://watch.thepasar.com
- Video (2:36): https://youtu.be/HMYJwvnwh4Y
- X post: https://x.com/sudigital/status/2132824567160734150
- Demo: open https://watch.thepasar.com and click **View demo (read-only)**
  - no Privy login, preloaded watchlist, live CoinGecko chart and insights for
  Fartcoin, Bonk, and dogwifhat.
- Radar: sign in at https://watch.thepasar.com, open **Radar** in the
  sidebar, search any Solana token or mint, and open its insight.
- Telegram webhook: `/v1/hooks/telegram` (secret set)
- APK: EAS project `@sudigital/thepasar`, package `com.thepasar.scanner`

Built 1-15 Dec 2026 for the Long Tail hackathon.

## Screenshots

![Pasar Watch sign-in with read-only demo](docs/screenshots/01-sign-in.png)

![Pasar Watch demo chart and chart brief](docs/screenshots/02-demo-chart.png)

![Pasar Watch token scan with passed checks](docs/screenshots/03-demo-scan.png)

![Pasar Watch token insights](docs/screenshots/04-demo-insights.png)

![Pasar Watch Radar](docs/screenshots/05-explorer.png)

![Pasar Watch insight safety verdict and passed checks](docs/screenshots/06-deep-dive-safety.png)

![Pasar Watch Add token dialog with AI-ranked and CoinGecko top recommendations](docs/screenshots/07-add-token-recommended.png)

![Pasar Watch Add token Custom mint tab for any Solana mint](docs/screenshots/08-add-token-custom-mint.png)

## Demo video

[Watch the current Pasar Watch demo](https://dev.thepasar-web.pages.dev/pasar-watch-demo.mp4) · [demo scripts (web + mobile)](docs/demo-script.md) · [Radar insight](docs/explorer-deep-dive.md)

The checked-in video is the 2:36 web cut recorded 2026-12-15 against
`watch.thepasar.com`; the mobile cut is a separate entry with its own video.

## Layout

| Path | Role |
| --- | --- |
| `apps/api` | The single Rust Cloudflare Worker. `/v1` routes and Durable Object price monitors. |
| `crates/core` | Pure domain logic: rules, CoinGecko normalization, safety verdict, evidence hash. |
| `apps/web` | React 19 + Vite + Tailwind + shadcn + Privy. |
| `apps/mobile` | Expo / React Native (Solana Mobile `expo-kit-wallet` template) + MWA. |

## API (Rust only)

`apps/api` exposes:

- `GET /v1/health`
- `POST /v1/scan` - Solana token facts + ThePasar safety card
- `POST /v1/demo/history`, `GET /v1/demo/insights/:address` - public read-only demo data for the three demo mints
- `POST /v1/history` - OHLCV closes for up to 6 mints (deepest pool per mint, Privy bearer)
- `GET /v1/tokens/:address/insights` - one token's market, safety, holders, pools, top traders, trades, tokenized-stock identity, and news (Privy bearer; `timeframe` query)
- `GET /v1/explorer/trending` - trending Solana pools and their base tokens (Privy bearer)
- `GET /v1/explorer/search?q=` - search Solana pools by name, symbol, or mint (Privy bearer)
- `GET|POST /v1/strategy-configs`, `DELETE /v1/strategy-configs/:id`
- `POST /v1/chart-brief` - read-only chart brief from the visible-token snapshot
- `GET|POST /v1/predictions`, `DELETE /v1/predictions/:id`, `POST /v1/decisions`
- `GET|POST /v1/rules`, `PUT|DELETE /v1/rules/:id`
- `POST /v1/evaluate`, `POST /v1/price/evaluate`
- `POST /v1/monitors`, `GET|DELETE /v1/monitors/:id` (internal secret)

The Coingecko key and the internal secret stay in the Worker. See
`apps/api/README.md`.

## How Coingecko API is used

`POST /v1/scan` fetches `/onchain/networks/solana/tokens/{mint}/info`, the token
pools, top holders, and the simple token price with the Pro `x-cg-pro-api-key`
header. The facts are normalized in `crates/core`, turned into a `looks_ok |
caution | avoid | unknown` verdict with reasons and passed checks (mint/freeze
authority, GT score, top-10 excluding LP, developer holding, liquidity, pool
age), and hashed into the evidence blob. An explicit honeypot `yes` is still
Avoid; `unknown` or missing honeypot flags are ignored on Solana because
CoinGecko does not support them there.

`GET /v1/tokens/:address/insights` fans out server-side to token info, pools,
top holders, top traders, trades, coin details, news, and the RWA issuer list.
The response carries a per-section `errors` map and a `receipts` map naming the
CoinGecko endpoint and fetch time behind each block; the watch chart's token
dialog renders it in a deep-dive dossier with Overview, Strategy, Prediction,
Safety, Market, Pools, Activity, and (when identified) Tokenized stock tabs.
Every surface shows "Data by Coingecko API"; verdicts and scores are
ThePasar's.

Radar uses two more Pro endpoints. `GET /v1/explorer/trending` reads
`/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex`
and `GET /v1/explorer/search?q=` reads
`/onchain/search/pools?query={q}&network=solana&include=base_token,quote_token,dex`.
`crates/core` joins the included token and DEX objects to each pool,
aggregates liquidity, 24h volume, buys, and sells per base token, and bounds
the response to 12 tokens and 10 pools. Both responses carry the same receipt
shape as insights and are cached for 60 seconds (bounded cache; `refresh=1`
bypasses it). See `docs/explorer-deep-dive.md` for the full section-to-endpoint
map.

## Strategy and forecast

Pasar Watch ships a composable strategy catalog: ten signal modules
(`ema_cross`, `triple_ema`, `macd_hist`, `rsi_reversion`, `stoch_rsi`,
`bb_breakout`, `bb_bounce`, `vwap_reclaim`, `mfi_flow`, `psar_flip`) and six
guardrail filters (`min_liquidity`, `pool_age`, `adx_trend`, `volume_spike`,
`buy_pressure`, `atr_stop`). The browser backtest and the Rust live monitor use
the same source semantics. The backtest reports raw return and a
liquidity-adjusted return after reserve-based slippage and 0.2% fees.

The watch chart draws four transparent forecasts for every visible token:

- **Monte Carlo GBM** - 500 seeded paths from the last 100 log returns; P10,
  P50, and P90.
- **ATR volatility cone** - the EMA(12) slope projected forward and widened by
  1.5 ATR(14) per square-root step.
- **Markov regime** - up, flat, and down states from half-standard-deviation
  moves, with a smoothed transition matrix for next-candle odds.
- **OU mean reversion** - an AR(1) pull back to the 20-candle mean with an
  Ornstein-Uhlenbeck variance band.

Token tabs and the chart brief share one deterministic signal: 35% strategy
backtest quality, 30% forecast direction/odds, 20% JEV confidence, and 15%
price momentum. Buy needs two aligned drivers (one in Aggressive mode) and a
score of at least 70 in Conservative, 60 in Balanced, or 50 in Aggressive; any
bearish driver blocks Buy. Below the mode's watch floor (45, 40, 35) or two
bearish drivers is Avoid; otherwise Watch. A prior Watch is held while the
score stays within 5 points below the watch floor; a prior Buy only moves
straight to Avoid with two bearish drivers and a score at least 5 points below
the floor.
The P50 forecast is the dotted line; P10 and P90 are the dashed cone. Manual
predictions show as a token-colored entry circle, a dashed target segment across
their horizon, and an outcome circle: filled for Hit, hollow for Missed, ring
for Open, which marks the live position while the call is still active. Forecasts run client-side from the same closed CoinGecko candles, are
seeded per token/candle/model, and are never persisted (ADR 0006). Open "What
this means" in the Forecast menu for the in-app explanation.

## How Solana is used

**Pasar Watch (web):** every dossier reads Solana on-chain data through
CoinGecko — mints, pools, holders, top traders, and recent trades — and pins the
result to one evidence hash. The evidence proof JSON exports the same hash and
the receipts behind each block.

**Pasar Scan (Seeker):** connects a Seeker wallet over MWA, scans a mint, then
signs and sends a memo carrying the mint, verdict, and evidence hash. The wallet
is the only place a key exists.

## Setup

```bash
bun install
rustup target add wasm32-unknown-unknown

# API
cd apps/api && cp .dev.vars.example .dev.vars   # add COINGECKO_API_KEY, INTERNAL_SECRET
cd ../.. && cargo test -p thepasar-core
cargo test -p thepasar-api
(cd apps/api && bunx wrangler dev --ip 0.0.0.0 --port 8787)

# Web
cd apps/web && cp .env.example .env             # VITE_PRIVY_APP_ID, VITE_APP_API_URL
bun run dev

# Mobile
cd apps/mobile && cp .env.example .env          # EXPO_PUBLIC_API_URL
bun install && bunx expo start --dev-client
```

### Run without a CoinGecko key

`THEPASAR_DATA_SOURCE=free` points the API at the keyless GeckoTerminal public
API (`api.geckoterminal.com/api/v2`) instead of the CoinGecko Pro onchain API.
The schema is the same, so scans, safety verdicts, charts, alerts and the
dossier keep working; the free profile is Solana-only and rate-limited
(~30 req/min). The free profile has no top traders, live trades, news, market
context or RWA feed (those endpoints are CoinGecko-only and return empty
sections on the dossier), and Radar's AI-ranked recommendations list needs the
default profile.

```bash
# apps/api/.dev.vars
THEPASAR_DATA_SOURCE=free
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com   # optional, for top holders
```

CoinGecko ids (`bitcoin`, `ethereum`) only work on the default profile
(`THEPASAR_DATA_SOURCE=coingecko`, requires `COINGECKO_API_KEY`). Top holders
come from Solana RPC on the free profile and are raw account shares (LP vaults
are not labelled), so treat the concentration as an estimate. Receipts name the
host that actually answered. The decision and the probed endpoint matrix are
in ADR 0007.

## Checks

```bash
bash scripts/gate.sh
```

## Status

- `apps/api` is Rust only; the TS BFF is removed (ADR 0003).
- The Consumer routes are in the Rust Worker: `/v1/me`, `/v1/addresses`,
  `/v1/rules`, `/v1/signals`, `/v1/telegram/link`, `/v1/strategy-configs`,
  `/v1/predictions`, plus the internal monitor webhook and the Telegram webhook.
- The judge demo is read-only; saving watchlists, rules, strategies, and
  predictions requires Privy sign-in.

## Attribution

Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's.
