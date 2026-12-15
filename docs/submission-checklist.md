# Long Tail submission checklist

Source checklist: https://faint-thicket-5vqq.here.now/start/index.html#submit
Deadline: **15 Dec 2026, 23:59 UTC** — submit on [Superteam Earn](https://superteam.fun/earn/hackathon/long-tail#tracks-section).

## Ready

- [x] Works end to end locally; README setup is complete.
- [x] Coingecko API data is core to both products.
- [x] Uses Solana: onchain data, Seeker MWA wallet, on-chain memo seal.
- [x] README has setup, `How Coingecko API is used`, `How Solana is used`, and env examples (`.dev.vars.example`, `.env.example`).
- [x] Data attributed wherever data is shown (`Data by Coingecko API`).
- [x] Four screenshots linked from README (`docs/screenshots/`).
- [x] X post draft with both tags in `docs/x-post.md`.
- [x] Radar + dossier feature, judge-facing deep dive (`docs/explorer-deep-dive.md`), and 2:37 agent-produced demo script including the workspace Add token (Recommended + Custom mint) beat (`docs/demo-script.md`).

## Remaining

- [x] Deployed the API worker and web app (`v0.1.0`), then re-tested live: `watch.thepasar.com` serves `assets/index-BGxVAI7G.js` with the Radar / More info / View token labels and the `Linked alert evidence` banner (Pages production deployment `62bb13f4.thepasar-web.pages.dev`; API worker version `3e67aec8-ca3a-461c-baf4-33b89e2a0cc3`). `/v1/health`, `/v1/demo/insights/<mint>?timeframe=1m` (10 thresholds, 8 margins) and `POST /v1/demo/history` return 200.
- [ ] Re-record the 2:37 demo video with the agent pipeline in `docs/demo-script.md` (edge-tts female VO, browser recorder, no phone): the checked-in 2:55 cut predates the `Linked alert evidence` banner (its alert link carries no `&evidence=`, frame at 2:22), stages the seal with no signature, leaves the 2:18–2:33 Telegram handoff on a desktop **Open Link** dialog, and spends 41 s in near-silence. The retake must show the pinned 64-hex hash from the downloaded proof JSON plus `Live scan evidence:`, must not claim the seal on camera, and must keep VO gaps ≤0.5 s.
- [ ] Upload the re-recorded `docs/pasar-watch-demo.mp4` to a public host and replace the README video link if needed.
- [ ] Post `docs/x-post.md` on X, tagging `@coingecko_api` and `@superteam`; add the post URL to README.
- [ ] Submit on Superteam Earn before the deadline.

## Earn submission copy

Paste-ready values; fill the two `<…>` placeholders once the video is public and the X post is live.

- **Repository:** https://github.com/Sudigital/thepasar.com
- **Live app:** https://watch.thepasar.com
- **Demo video:** `<public video URL>`
- **X post:** `<posted tweet URL>`
- **Track:** pick one — **Analytics** if the entry leans on the Deep Dive dossier, verdict margin and receipt trail; **Trading** if it leans on threshold rules, Telegram alerts and the chart. Do not spread the entry across both.
- **Description:** ThePasar turns any Solana long-tail token into an evidence file you can read before you buy. Every Deep Dive section carries the exact CoinGecko endpoint and fetch time behind it; ThePasar's safety core derives a verdict, the distance to the next verdict band, and one evidence hash, all exportable as proof JSON. Threshold rules run on the edge and fire in Telegram with a deep link back to the pinned evidence hash, and Pasar Scan on Seeker seals the verdict onchain through Mobile Wallet Adapter. Data by CoinGecko API; verdicts and scores are ThePasar's.

## Deploy commands

Root `.env` already has `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`; export them without printing them.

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
