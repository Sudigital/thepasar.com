# Pasar Scan (mobile)

Seeker app for ThePasar's Long Tail submission: scan a Solana mint before you
buy, read ThePasar's safety verdict and what would flip it, browse Radar, and
open the CoinGecko-backed token dossier. Built from the Solana Mobile
`expo-kit-wallet` template, so Mobile Wallet Adapter is wired from the start.

## What works

- **Wallet sign-in.** Connect through Mobile Wallet Adapter, sign Privy's SIWS
  message, and the app holds a Privy session the ThePasar API already verifies.
  The session survives a restart; sign-out clears it.
- **Scan.** Paste a mint or scan its QR (`solana:` transfer requests read the
  `spl-token`). The card shows the verdict, reasons, passed checks, price,
  liquidity, holder concentration, GT score, developer holding, the ten
  thresholds, and every "what flips this verdict" margin with its distance.
- **Evidence proof.** Share the mint-scoped JSON proof, including the evidence
  hash and Coingecko attribution.
- **Seal on Solana.** Sign and send a memo with the mint, verdict, and evidence
  hash; open the transaction in Solana Explorer.
- **Radar.** Trending Solana tokens and pools, search by name, symbol, or mint,
  and a direct path into the dossier.
- **Token dossier.** Overview, Safety, Market, Pools, and Activity tabs with
  per-section receipts and per-section upstream errors.
- **Wallet.** Balance, chain activity grouped by day, `.skr` primary domain, and
  the Seeker Genesis Token check.
- **Cluster.** Devnet, testnet, localnet, or mainnet with a custom RPC URL.

Scanning works signed out; Radar and the dossier ask for the wallet session.

## Run

```bash
bun install
cp .env.example .env   # fill EXPO_PUBLIC_PRIVY_CLIENT_ID
bunx expo start --dev-client
```

The app ships native modules (Privy, camera, secure storage), so a JavaScript
reload is not enough after a fresh checkout:

```bash
bunx expo run:android   # builds the dev client and installs it on the device
```

`.env`:

| Variable                      | Meaning                                                          |
| ----------------------------- | ---------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`         | The Rust Worker; defaults to `https://api.thepasar.com`          |
| `EXPO_PUBLIC_PRIVY_APP_ID`    | Privy app id; defaults to the web app id                         |
| `EXPO_PUBLIC_PRIVY_CLIENT_ID` | Privy app client id for this native app; wallet login must be on |

Without a client id the app still scans, but Radar and the dossier show a
sign-in setup notice instead of a broken button.

## Checks

```bash
bun run test
bunx tsc --noEmit
bun run lint:check
bun run format:check
```

## How CoinGecko API is used

Every fact in the safety card and the dossier is CoinGecko data fetched by the
ThePasar Worker: token and pool facts, holders, pools, top traders, trades,
news, tokenized-stock identity, and market context. The app never holds the
CoinGecko key; it reads the worker's rated responses and displays each section's
receipt (endpoint plus fetch time). Verdicts, margins, and scores are ThePasar's,
not CoinGecko's, and the attribution line follows every safety or dossier block:
"Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's."

## How Solana Mobile is used

- Mobile Wallet Adapter connects, signs the SIWS message, and seals checks.
- The seal is a v0 transaction with a memo instruction; it preflights the fee
  against the wallet balance first.
- `.skr` and the Seeker Genesis Token are read from mainnet for identity.

## Build the APK

```bash
bunx eas-cli login
bunx eas-cli build --platform android --profile preview
```

`eas.json` uses the `preview` profile with `android.buildType: apk` and internal
distribution.

## Notes

- `apps/api` is Rust only; this app is a TypeScript client and never holds the
  Coingecko key or the internal secret.
- The app mirrors `apps/web`'s API contract in `src/lib/api-types.ts`; there is
  no shared package, because EAS uploads only this directory.
