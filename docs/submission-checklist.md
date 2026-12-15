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
- [x] 2:55 demo video recorded (`docs/pasar-watch-demo.mp4`), script in `docs/demo-script.md`.
- [x] X post draft with both tags in `docs/x-post.md`.
- [x] Deep Dive Explorer feature, judge-facing deep dive (`docs/explorer-deep-dive.md`), and 2:55 demo script including the workspace Add token (Recommended + Custom mint) beat (`docs/demo-script.md`).

## Remaining

- [ ] Deploy the branch API and web app (commands below), then re-test live in an incognito window.
- [x] Re-recorded the 2:55 demo video from the signed-out landing page through Privy sign-in, the Explorer deep dive, the safety margin + evidence proof, the workspace Add token beat, the real TwoStrangers rule alert in Telegram, the tappable deep link back to the Safety tab, and the Pasar Scan capture (`docs/pasar-watch-demo.mp4`, 1440x900, voiceover + burned-in captions; Pasar Scan beat uses the shared safety-card capture because no Seeker device was attached).
- [ ] Upload `docs/pasar-watch-demo.mp4` to a public host and replace the README video link if needed.
- [ ] Post `docs/x-post.md` on X, tagging `@coingecko_api` and `@superteam`; add the post URL to README.
- [ ] Submit on Superteam Earn before the deadline.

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
