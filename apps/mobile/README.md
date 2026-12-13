# Pasar Scan (mobile)

Seeker app for ThePasar's Long Tail submission. Built from the official Solana
Mobile `expo-kit-wallet` template; keeps the Mobile Wallet Adapter connection and
adds the Pasar scan card.

## Run

```bash
bun install
bunx expo start --dev-client
```

Set `EXPO_PUBLIC_API_URL` in `.env` to the Rust Worker, e.g.
`http://192.168.1.10:8787` for a phone on the same Wi-Fi, or the deployed URL.

## What works

- Mobile Wallet Adapter connection on the Seeker / Android.
- Paste a Solana mint; call `POST /v1/scan` on the Rust Worker.
- Safety card: verdict, reasons, price, 24h change, liquidity, top-10 holders,
  GT score, evidence hash, Coingecko attribution.
- Seal the check on Solana: signs and sends a memo with the mint, verdict, and
  evidence hash, then opens the transaction in Solana Explorer.
- Recent checks kept in memory.

## Checks

```bash
bun run test
bunx tsc --noEmit
```

## Build the APK

```bash
bunx eas-cli login          # or set EXPO_TOKEN
bunx eas-cli init
bunx eas-cli build --platform android --profile preview
```

`eas.json` uses the `preview` profile with `android.buildType: apk` and internal
distribution. The EAS project id is written to `app.json` by `eas init`.

## Notes

- `apps/api` is Rust only; the mobile is a TS client and never holds the
  Coingecko key.
- Verdicts and scores are ThePasar's, not Coingecko's; data by Coingecko API.
