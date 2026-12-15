# Deep Dive Explorer: judge deep dive

ThePasar's answer to the long tail of Solana: find a token, open one evidence
dossier, and read the facts in plain language before you buy. Verdicts and
scores are ThePasar's; CoinGecko supplies the raw market and on-chain data, and
every section names the exact endpoint and fetch time behind it.

## The problem

A new Solana mint can be found in seconds, but its facts are spread across
pools, holders, trades, and market feeds. A buyer has to answer four questions
in a row:

1. Is this token liquid and structurally safe?
2. Who holds it, and where is it trading right now?
3. Is momentum improving or fading?
4. Can I be told when something changes without staring at a chart?

The Deep Dive Explorer puts all four in one place, and the Watch layer turns
the answers into rules and signals.

## The 45-second demo path

1. Open **Explorer** in Pasar Watch. Trending Solana pools and their base
   tokens load from CoinGecko.
2. Search `BONK` (or paste any Solana mint). Results show matching tokens,
   their pool metrics, and the pools behind them.
3. Click **Deep dive** on a token. The dossier opens with eight possible tabs:
   **Overview, Strategy, Prediction, Safety, Market, Pools, Activity**, plus
   **Tokenized stock** when CoinGecko identifies an RWA issuer for the mint.
4. Click **Watch** to put the token on the watchlist, or **Watching** to jump to
   the chart.
5. Open **Safety**, **Pools**, **Activity** to show the verdict, the evidence
   hash, and the CoinGecko receipts.

Everything in that path is live: no fixture data, no mock responses.

## Adding more tokens from the workspace

The **Add token** dialog (top-left **Pasar Watch / Solana long-tail** →
**Add → Token**) proves the watchlist is not limited to the demo set or the
Explorer suggestions:

- **Recommended** — a scrollable, AI-ranked list drawn from CoinGecko's Solana
  top (tokens such as TRUMP, PENGU, BONK, WIF, USELESS, FARTCOIN, BAN, DOG),
  each with symbol, name, AI / CoinGecko top badges, price, 24h change, and an
  **Add** / **Remove** button reflecting the current watchlist.
- **Custom mint** — paste any Solana mint address, one or many (new lines or
  commas). Addresses are validated client-side, invalid entries are skipped
  with a clear message, and every valid mint is added to the watchlist and
  chart. The form is labelled **Solana mint addresses** with the helper
  “Paste any Solana mint — one or several, separated by new lines or commas.”
- The chart supports up to 6 tokens; the dialog shows the current limit and
  disables **Add** once the chart is full. Every token added from either tab
  opens the same Deep Dive dossier and receipts.

## What each tab proves

| Tab | What the judge sees | Why it matters |
| --- | --- | --- |
| **Overview** | Token identity, GT verified badge, price, 24h, market cap, volume, liquidity, GT score, holder count, description, market detail, headlines, receipts | A complete plain-language identity and market brief for the token, all from CoinGecko. |
| **Strategy** | Deterministic token signal (Buy/Watch/Avoid + score + conviction), saved threshold rules, saved JSON strategies for this mint | The token is connected to a rule the edge will actually watch. |
| **Prediction** | Chart forecast model, expected move, next-candle up/flat/down odds, manual predictions with JEV review | A traceable forward view, never a black box. |
| **Safety** | Verdict in `looks_ok` / `caution` / `avoid` / `unknown`, reasons, passed checks, evidence hash, GT score breakdown, holder distribution, top-10 holders | ThePasar's own call, computed by the Rust safety core from CoinGecko facts. |
| **Market** | Global market cap, 24h volume, BTC/ETH dominance, top gainers/losers, trending searches | Context: is the long tail moving with the market or against it? |
| **Pools** | Up to five Solana pools, DEX, liquidity, window volume/change, buys/sells, momentum across 5m / 15m / 30m / 1h / 6h / 24h | Where the token actually trades, and whether flow is building or fading. |
| **Activity** | Up to five top traders with realized PnL, and the last ten on-chain trades from the token's window | Who is moving the token, and at what price. |
| **Tokenized stock** | RWA issuer identity, tokenized markets, off-hours price moves | CoinGecko's RWA data covers tokenized stocks, ETFs, and commodities without a second product. |

## Data and receipt map

All routes below are served by the single Rust Cloudflare Worker in `apps/api`
under `/v1`. The CoinGecko key stays in the Worker; the browser only holds a
Privy access token.

| UI section | ThePasar route | CoinGecko Pro endpoint(s) |
| --- | --- | --- |
| Explorer trending | `GET /v1/explorer/trending` | `/onchain/networks/solana/trending_pools?page=1&include=base_token,quote_token,dex` |
| Explorer search | `GET /v1/explorer/search?q=…` | `/onchain/search/pools?query={q}&network=solana&include=base_token,quote_token,dex` |
| Summary + safety facts | `GET /v1/tokens/{address}/insights` | `/onchain/networks/solana/tokens/{address}/info`, `/pools?page=1&include=dex`, `/onchain/simple/networks/solana/token_price/{address}?include_24hr_price_change=true`, `/top_holders?holders=20` |
| Overview context + market detail | same | `/coins/{coin_id}?localization=false&tickers=false&market_data=true&…` |
| Safety + holders | same | `/info`, `/top_holders?holders=20` |
| Pools | same | `/pools?page=1&include=dex` |
| Activity | same | `/trades?per_page=50`, `/top_traders?traders=20&sort=realized_pnl_usd_desc` |
| Headlines | same | `/news?coin_id={coin_id}&per_page=20` |
| Market tab | same | `/global`, `/coins/top_gainers_losers?vs_currency=usd&duration=24h&top_coins=1000`, `/search/trending` |
| Tokenized stock | same | `/rwas/list?per_page=250`, `/rwas/{candidate}?tokens=true&tokenized_market_data=true`, `/rwas/{candidate}/tickers?order=volume_desc`, `/coins/{coin_id}/market_chart?vs_currency=usd&days=30` |
| Chart history | `POST /v1/history` | `/onchain/networks/solana/tokens/{address}/info`, `/pools?page=1`, `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` |
| Scan safety card | `POST /v1/scan` | `/info`, `/pools?page=1`, `/top_holders?holders=20`, token price |

Every insight response carries:

- `receipts`: a map from section name to `{ endpoint, fetched_at }`. The UI
  renders it as `CoinGecko · <endpoint> · fetched <time>` beside the block.
- `errors`: a per-section map so one failed endpoint does not blank the dossier.
  Raw upstream HTTP failures are collapsed into readable one-line messages in
  the UI.
- `timeframe` / `window`: the selected chart window (for example `1m` /
  `m5`), which controls the trades cutoff and the pool momentum window.

Attribution is on every surface: **Data by CoinGecko API. Verdicts and scores
are ThePasar's, not CoinGecko's.**

## How the pieces work

### One Rust Worker, one browser

```
apps/web (React 19 + Vite)                 apps/api (Rust Worker)
  ExplorerView ── Privy bearer ──────────▶ /v1/explorer/trending
      │                                    /v1/explorer/search
      │                                    /v1/tokens/:address/insights
      ▼                                          │
  TokenInsightsDialog                            ▼
  Overview/Strategy/Prediction/            CoinGecko Pro API
  Safety/Market/Pools/Activity             (key server-side)
```

- **Idle work runs on the edge.** Price monitors and strategy checks run in
  Rust Durable Objects on an interval; the browser tab can be closed.
- **Auth is Privy JWT.** `apps/api/src/v1/auth.rs` verifies the bearer token
  against Privy JWKS with the app audience. Every user-scoped row (watchlist,
  rules, strategies, predictions, signals) is filtered by the authenticated
  subject.
- **Caches are bounded.** Explorer feeds and insights use 60-second,
  capacity-bounded in-memory caches; the RWA list is cached for 24 hours.
  `refresh=1` bypasses the cache.
- **Attribution and provenance are data, not paint.** The receipts come from
  the same Rust handler that fetches the upstream payload, so a section cannot
  render without the endpoint that produced it.

### The Safety verdict (ThePasar's own)

`crates/core/src/safety.rs` turns normalized CoinGecko token facts into a
verdict:

- **Avoid** for live mint or freeze authority, an explicit honeypot `yes`,
  liquidity below $50k, top-10 concentration above 60% (excluding LP), GT
  score below 30, developer holding above 10%.
- **Caution** for top-10 above 40%, GT score below 50, developer holding above
  5%, a pool less than a day old or with no age, sell pressure above 60% of
  24h trades, liquidity below $250k, or any other required fact missing
  (top-10, GT score, developer holding, pool age, or 24h buy/sell counts).
- **Looks OK** only when the checks pass.

Every fact is serialized canonically and SHA-256 hashed into the **evidence
hash** shown on the card and in the dossier header. Pasar Scan carries the
same hash into an on-chain memo signed through Mobile Wallet Adapter.

### The deterministic token signal

The Strategy and Prediction tabs share one resolver
(`apps/web/src/lib/token-signal.ts` plus the Rust strategy monitor):

- 35% strategy backtest quality
- 30% forecast direction and odds
- 20% JEV confidence
- 15% price momentum

Buy needs two aligned drivers (one in Aggressive mode) and a score of at least
70 Conservative, 60 Balanced, or 50 Aggressive; any bearish driver blocks Buy.
Below the mode's watch floor (45 / 40 / 35) or with two bearish drivers is
Avoid; otherwise Watch. A prior Watch is held while the score stays within 5
points below the watch floor; a prior Buy only moves straight to Avoid with
two bearish drivers and a score at least 5 points below the floor.

Forecasts are display-only and deterministic: Monte Carlo GBM (500 seeded
paths over the last 100 log returns), ATR volatility cone, Markov regime, and
Ornstein-Uhlenbeck mean reversion run client-side on the same closed candles
the chart already holds.

## Explorer implementation notes (for reviewers)

- **Normalization lives in `crates/core/src/explorer.rs`.** CoinGecko's
  `included` sidecar array carries token and DEX objects; the parser joins
  them to each pool, aggregates liquidity / volume / buys / sells per base
  token, keeps quote symbols, and bounds output to 12 tokens and 10 pools.
- **Routes live in `apps/api/src/v1/explorer.rs`** and are mounted in
  `apps/api/src/lib.rs`: `GET /v1/explorer/trending`,
  `GET /v1/explorer/search?q=`. Both require a Privy bearer token; queries are
  trimmed, capped at 64 characters, and URL-encoded before reaching CoinGecko.
- **UI lives in `apps/web/src/components/explorer-view.tsx`.** It reuses the
  existing `TokenInsightsDialog` so the Explorer does not fork the dossier UI.
  Search, empty, loading, error + retry, Watch, and view-on-chart states are
  covered by `explorer-view.test.tsx`.
- **Demo mode stays read-only.** The judge demo still opens without login for
  the three demo mints; Explorer appears once signed in so arbitrary token
  dossiers never bypass the read-only demo's three-mint guard.

## Limitations and honest claims

- Explorer endpoints require sign-in; the read-only judge demo is scoped to
  Fartcoin, Bonk, and dogwifhat.
- CoinGecko caps top traders/pools/held data by plan and token; sections render
  a clear empty state or a readable error when upstream has no rows.
- The token signal is a transparent heuristic, not financial advice.
- Forecasts are display-only and never persisted or used as live alerts.

## Try it

1. Sign in at <https://watch.thepasar.com>.
2. Open **Explorer** in the sidebar.
3. Search `BONK`, open **Deep dive**, and walk **Overview → Safety → Pools →
   Activity → Strategy → Prediction**.
4. Check the receipt under each section, then click **Watch** to add the token
   to the chart and set a rule.
