# ThePasar glossary

The ubiquitous language shared by the products, the API, and the tests. When a
term is resolved, add it here; keep this page vocabulary only.

## Products

- **ThePasar** - the two Long Tail products below, sharing the Rust API and the
  safety core.
- **Pasar Watch** - the Consumer web app: scan a Solana mint, keep a watchlist,
  set watch rules, receive signals in the app and Telegram.
- **Pasar Scan** - the Seeker app: scan a Solana mint, read the safety card, and
  seal the check on Solana.

## Domain terms

- **Scan** - one fetch of a Solana token's facts from CoinGecko and the resulting
  safety card.
- **Safety card** - the ThePasar verdict (`looks_ok`, `caution`, `avoid`,
  `unknown`), the reasons, the token facts, and the evidence hash.
- **Verdict** - ThePasar's own judgement about a token. Never a CoinGecko field.
- **Evidence hash** - the SHA-256 of the canonical token facts. The card and the
  on-chain memo share it.
- **Token insight** - the on-demand CoinGecko dossier for one Solana mint,
  opened from its chip below the chart or from Radar: market summary, safety
  card, pools, holders, top traders, trades, tokenized-stock identity, and
  headlines.
- **Radar** - Pasar Watch's discovery surface (`apps/web`): trending Solana
  pools and base tokens from CoinGecko, plus token/pool search by name, symbol,
  or mint. Opens the insight for any Solana mint.
- **Insight** - ThePasar's dossier viewed in the token insight dialog:
  Overview, Strategy, Prediction, Safety, Market, Pools, Activity, and
  Tokenized stock tabs, with per-section data receipts.
- **Data receipt** - the endpoint and fetch time shown beside a token-insight
  section, so the source of every block is visible.
- **Tokenized stock** - a token issued against a stock, ETF, or commodity;
  CoinGecko groups every issuer's token for one underlying as one RWA asset.
- **Watchlist** - the user's saved Solana mints.
- **Watch rule** - one metric/operator/threshold the API checks on an interval.
- **Wallet sign-in** - Pasar Scan's session: the Solana wallet signs a Privy SIWS
  message through Mobile Wallet Adapter and Privy issues the token the API
  verifies. The wallet address is a linked account; the Privy subject keys the
  user's rows.
- **Strategy** - a saved combination of signal modules and guardrail filters,
  backtested in the browser and evaluated by the live monitor.
- **Signal module** - one selectable entry/exit rule computed from OHLCV, such
  as an EMA cross, RSI reversion, or Markov-style momentum shift.
- **Guardrail filter** - a condition that must pass before entry: minimum
  liquidity, pool age, ADX trend strength, volume spike, buy pressure, or an ATR
  trailing stop.
- **Backtest** - the long-only simulated run of a strategy over closed candles,
  reporting raw and liquidity-adjusted return.
- **Prediction** - a user-authored directional price call with a target and
  horizon, reviewed by JEV.
- **JEV** - ThePasar's pre-save review model: it returns add / wait / skip
  probabilities for a strategy or a 0-100% probability (noul) that a price call
  lands. Never a CoinGecko field.
- **Forecast** - a model-computed forward view over the next N candles; a
  range, never a verdict.
- **Forecast cone** - the P10/P50/P90 percentiles of a forecast.
- **Forecast model** - Monte Carlo GBM, ATR cone, Markov regime, or
  Ornstein-Uhlenbeck reversion.
- **Regime** - the trending-up, trending-down, or ranging label derived from the
  recent close history.
- **Monitor** - the Durable Object that wakes, fetches a snapshot, and fires a
  webhook when a watch rule matches.
- **Signal** - a stored match of a watch rule: snapshot, verdict, reasons, and a
  rationale.
- **Token signal** - the Buy/Watch/Avoid score for one token computed from its
  strategy, forecast, JEV decision, and momentum.
- **Signal mode** - the Conservative, Balanced, or Aggressive preset that sets
  the token signal's buy and watch thresholds.
- **Signal board** - the deterministic numeric summary of the visible chart
  tokens in the chart brief.
- **Chart brief** - the read-only snapshot summary of the visible chart tokens;
  its numeric facts come from the Signal board.
- **API** - the Rust Cloudflare Worker at `apps/api`; the only backend.

## Product invariants

- `apps/api` is Rust only; the web and mobile are TypeScript clients.
- The Coingecko key and the internal secret never reach a browser or a phone.
- Every user-scoped row is filtered by the authenticated subject.
- Coingecko data is attributed wherever it appears; verdicts and scores are
  ThePasar's, not CoinGecko's.
