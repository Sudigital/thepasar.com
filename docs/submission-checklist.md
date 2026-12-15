# Long Tail submission checklist

Source checklist: https://faint-thicket-5vqq.here.now/start/index.html#submit
Deadline: **15 Dec 2026, 23:59 UTC** — submit on [Superteam Earn](https://superteam.fun/earn/hackathon/long-tail#tracks-section).

## Two entries, two products

| Entry | Product | Code | Track |
| --- | --- | --- | --- |
| Pasar Watch | Web + Rust API | `apps/web` + `apps/api` + `crates/core` | **Trading & Financial Markets** |
| Pasar Scan | Seeker | `apps/mobile` | **Seeker Mobile Apps** |

Do not spread one entry across two tracks. Do not put Pasar Scan, a phone, or an
on-chain seal in the Pasar Watch video.

## Submission blockers — Pasar Watch

- [x] Merged `docs/PASAR-35` as #8 (squash `4a02faf`); `dev`, the default branch, carries the 2:36 cut.
- [x] Uploaded the cut to YouTube and set it as the Earn **Demo video**: https://youtu.be/HMYJwvnwh4Y. The Pages mp4 stays the README fallback.
- [x] Posted the web X draft and put the tweet URL in the README Live section and the Earn copy: https://x.com/sudigital/status/2132824567160734150

## Pasar Watch (web) — build complete

- [x] Works end to end locally; README setup is complete.
- [x] Coingecko API data is core to the product.
- [x] Uses Solana: on-chain mints, pools, holders, trades, and the evidence hash.
- [x] README has setup, `How Coingecko API is used`, `How Solana is used`, and env examples (`.dev.vars.example`, `.env.example`).
- [x] Data attributed wherever data is shown (`Data by Coingecko API`).
- [x] Four screenshots linked from README (`docs/screenshots/`).
- [x] X post draft with both tags in `docs/x-post.md` (web version).
- [x] Radar + dossier feature, judge-facing write-up (`docs/explorer-deep-dive.md`), and the web demo script (`docs/demo-script.md` Part 1).
- [x] Deployed the API worker and web app (`v0.1.0`), then re-tested live: `watch.thepasar.com` serves `assets/index-BGxVAI7G.js` with the Radar / More info / View token labels and the `Linked alert evidence` banner (Pages production deployment `62bb13f4.thepasar-web.pages.dev`; API worker version `3e67aec8-ca3a-461c-baf4-33b89e2a0cc3`). `/v1/health`, `/v1/demo/insights/<mint>?timeframe=1m` (10 thresholds, 8 margins) and `POST /v1/demo/history` return 200.
- [x] Re-recorded the web cut per `docs/demo-script.md` Part 1: `docs/pasar-watch-demo.mp4` is now 2:36.2, 1440×900, 30 fps, 13.51 MB, −14.0 LUFS, male VO with small bottom captions, a logo closing card, the 64-hex `evidence=` deep link and **Linked alert evidence** banner, no Pasar Scan.
- [x] Web cut hosted at https://dev.thepasar-web.pages.dev/pasar-watch-demo.mp4 (video/mp4, 200); README links it.
- [x] Posted the web X draft; the URL is in README Live.
- [x] Submitted the web entry on Superteam Earn (`Submission Received`, 652nd submission); track **Trading & Financial Markets**.

## Pasar Scan (mobile) — blocked

- [ ] Split `apps/mobile` to its own repo (or a standalone subtree) with its own README, `.env.example`, screenshots, and X post.
- [ ] Build the APK (`bunx expo run:android`) and connect a Seeker/emulator with a wallet app. No APK is checked in; `adb devices` is empty; the EAS token was rejected.
- [ ] Record per `docs/demo-script.md` Part 2: MWA connect → paste mint → safety card → seal memo → signature → Explorer tx. Do not stage a seal.
- [ ] Upload the mobile cut publicly; write the mobile README; post the mobile X draft.
- [ ] Submit the mobile entry on Superteam Earn; track **Seeker Mobile Apps**.

## Earn submission copy — Pasar Watch

Paste-ready values; fill the two `<…>` placeholders once the video is on one of
the listing's hosts and the X post is live.

- **Repository:** https://github.com/Sudigital/thepasar.com
- **Live app:** https://watch.thepasar.com
- **Demo video:** https://youtu.be/HMYJwvnwh4Y — fallback that plays:
  https://dev.thepasar-web.pages.dev/pasar-watch-demo.mp4
- **X post:** https://x.com/sudigital/status/2132824567160734150
- **Track:** **Trading & Financial Markets**.
- **Description:** ThePasar turns any Solana long-tail token into an evidence file you can read before you buy. Every Radar section carries the exact CoinGecko endpoint and fetch time behind it; ThePasar's safety core derives a verdict, the distance to the next verdict band, and one evidence hash, all exportable as proof JSON. Threshold rules run on the edge and fire in Telegram with a deep link back to the pinned evidence hash. Data by CoinGecko API; verdicts and scores are ThePasar's.

## Earn submission copy — Pasar Scan

- **Repository:** `<mobile repo URL>`
- **APK / build:** `<EAS build or APK URL>`
- **Demo video:** `<public mobile video URL>`
- **X post:** `<posted mobile tweet URL>`
- **Track:** **Seeker Mobile Apps**
- **Description:** Pasar Scan runs the same Rust safety core on Seeker: paste any Solana mint, read the verdict, passed checks, facts, and evidence hash, then seal the check on Solana through Mobile Wallet Adapter. The memo carries the mint, verdict, and evidence hash; the transaction opens in Solana Explorer. Data by CoinGecko API; verdicts and scores are ThePasar's.

## Deploy commands

Root `.env` already has `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`; export
them without printing them.

```bash
set -a; . ./.env; set +a

# API Worker (thepasar-api)
cd apps/api
WRANGLER_SEND_METRICS=false ../../node_modules/.bin/wrangler deploy
cd ../..

# Web (Cloudflare Pages project thepasar-web)
cd apps/web
bun run build
WRANGLER_SEND_METRICS=false ../../node_modules/.bin/wrangler pages deploy dist --project-name thepasar-web
cd ../..
```

Live smoke checks after deploy:

```bash
curl -sS -X POST https://api.thepasar.com/v1/demo/history \
  -H 'content-type: application/json' \
  -d '{"addresses":["9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump"],"timeframe":"hour","limit":24}'
# expect HTTP 200 with series; open https://watch.thepasar.com incognito and click View demo.
```
