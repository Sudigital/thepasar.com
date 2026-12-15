# ThePasar demo videos

Two separate entries, two separate cuts. One product per video.

| Cut | Product | Entry | Target | Where |
| --- | --- | --- | --- | --- |
| **Part 1** | Pasar Watch | Long Tail — Trading & Financial Markets | 2:30–2:37 | `https://watch.thepasar.com` |
| **Part 2** | Pasar Scan | Long Tail — Seeker Mobile Apps | 1:30–2:00 | Seeker / Android emulator |

**Hard rule:** the web cut never shows Pasar Scan, a phone, MWA, or an on-chain
seal. The mobile cut owns those claims. The checked-in
`docs/pasar-watch-demo.mp4` is the 2:36 web-only cut recorded 2026-12-15; the
retired 2:55 cut mixed both products and lives only in git history.

**1-hour runway:** the web cut is the critical path and fits; the mobile cut is
blocked on an APK/device (see Part 2). Record web first, upload, submit the web
entry, then build mobile.

## Recorded web cut (2026-12-15)

Measured on `docs/pasar-watch-demo.mp4` (156.2 s, 1440×900, 30 fps, 13.51 MB):

- **Radar label**, BONK dossier, Safety verdict + **What flips this verdict**,
  proof export, Pools/Activity, Strategy/Prediction, chart + Chart brief, the
  AI-ranked Add token list, **Custom mint** for TwoStrangers, the Fartcoin
  check card, and a TwoStrangers strategy with Telegram on all appear in order.
- **Pinned evidence.** 2:13.7–2:24.5 opens
  `?token=<TWO>&view=safety&evidence=c5e4c05a…` with a 64-hex hash in the top
  URL chip, the **Linked alert evidence** banner, and a differing
  **Live scan evidence:** hash after Refresh.
- **Mix:** −14.0 LUFS integrated, −1.5 dBTP, LRA 4.9; H.264 CRF 18, 570 kbps,
  AAC 114 kbps.
- **Captions:** male VO burned in at 14 px, bottom-centred, rewritten to
  ThePasar / GT / JEV / AI (28 events); no `Pah-sar`.
- **Closing card:** the Pasar logo mark above the ThePasar wordmark,
  `watch.thepasar.com`, and the CoinGecko attribution.
- **Two copies, one cut.** `docs/pasar-watch-demo.mp4` is the source;
  `apps/web/public/pasar-watch-demo.mp4` is the served copy at
  `https://dev.thepasar-web.pages.dev/pasar-watch-demo.mp4`. A retake replaces
  both, then redeploys the Pages project.
- **No mobile claims:** no Pasar Scan, phone, MWA, or seal; the retired 2:55
  cut had the stale Deep Dive Explorer label, no pinned evidence, a static
  Telegram crop, a Pasar Scan promo card, and 41 s of dead air.
- **Open gap:** the 14 VO lines contain 126 s of speech, so inter-beat pauses
  run ≈1–2 s (longest 2.0 s) to reach the 2:30 length; hitting ≤0.5 s would
  land the cut at ≈2:10, below the target. Not blocking.

The defects below belong to the **retired 2:55 cut** and are fixed above:

- **Stale label.** 0:17 and the dossier still say **Deep Dive Explorer**; the
  app now says **Radar** (PASAR-34). The cut predates the rename, not just the
  evidence banner.
- **No pinned evidence.** 2:23–2:32 lands on the TwoStrangers Safety tab with
  the live hash `1303f9ed1ae9…` and no **Linked alert evidence** banner, no
  `evidence=` in a URL bar. The alert crop's hashes (`daf41df674d6`,
  `17dc8ed8750c`, `33e4b6638214`) never match the dossier.
- **Telegram beat is a still.** 2:19–2:21 is a cropped Telegram chat screenshot
  with a caption overlay; nothing is tapped. **Correction:** there is no
  desktop **Open Link** dialog at 2:22 — the earlier review was wrong. The real
  defect is the static crop, not a dialog.
- **Pasar Scan beat is a marketing card.** 2:34–2:44 shows a "Token inspection"
  promo, no tap, no signature, no Explorer link, while the VO claims a seal.
  The web cut drops it; the mobile cut must show the real transaction.
- **41 s of silence** in 175 s (15 gaps ≥1.2 s; longest 6.9 s at
  2:26.3–2:33.3).
- **Mix is quiet:** **−20.4 LUFS** integrated, −5.8 dBTP, LRA 5.0. (Not −23.4;
  correct the earlier review.) Target −14 LUFS.
- **Master is thin:** 399 kbps. Export CRF 18–20.
- **End card** 2:46–2:54 (9 s) after the Pasar Scan promo; 2:54.7–2:55 black.
- **Not blocking:** `test-3982@privy.io` and the 12:25/12:30/12:35 timestamps
  are fine for a demo.

---

# Part 1 — Pasar Watch (web)

**Target:** 2:30–2:37, under 3:00, 1440×900, 30 fps, male VO, burned-in
captions. No phone, no Seeker, no Pasar Scan, no seal claim.

**One-line pitch:** ThePasar turns a Solana long-tail token into an evidence
file you can read before you buy, then watches it for you.

**Source of truth:** the live app at `https://watch.thepasar.com`, not
`localhost`.

## Preflight (signed in)

- Account `test-5054@privy.io`, OTP `062928`.
- Watchlist has **5 tokens** (WIF, TRUMP, PENGU, Fartcoin, Bonk); **one slot
  free** (limit 6). Do not use TRUMP for the Add beat — it is already watched.
  Add **TwoStrangers** via **Custom mint**.
- Close the **Chart brief** dialog (it opens on load); set the chart to `1m`.
- Wait for Radar trending, BONK quick search, and the **Recommended** list to
  finish loading; no skeleton frames.
- Clean 1440×900 window at 100% zoom, no notifications, no other tabs.
- Generate the 14 VO files with `edge-tts` (see **Voice**) before touching the
  screen recorder.

## Beats

| Time | On screen | Voiceover | Caption |
| --- | --- | --- | --- |
| 0:00–0:07 | Signed-out **landing**: `Know what you're buying.`, evidence-map schematic, Privy card. Slow scroll/hover across the map. | Everyone can buy a token in two seconds. Almost nobody can tell you what's inside it. | **The long tail of Solana, read before you buy.** |
| 0:07–0:17 | **Continue with Privy** → `test-5054@privy.io` → OTP `062928` → signed-in workspace. | This is ThePasar. Sign in with Privy, email or wallet, and your watchlist, rules, and signals follow your account. | **Privy sign-in → your evidence workspace** |
| 0:17–0:26 | **Radar** in the sidebar. Trending Solana tokens and pools; eyebrow, search bar, quick-search chips. | Live CoinGecko data flows through one Rust Cloudflare Worker, and ThePasar's safety core turns it into a verdict. | **Radar: every Solana token, one safety core** |
| 0:26–0:37 | **BONK** quick search → **More info** on Bonk. | Search any token by symbol or mint. Here's Bonk. Open the Radar dossier: one file, a receipt under every section. | **One dossier, a receipt under every section** |
| 0:37–0:47 | **Overview** tab: summary stats, GT verified, Caution badge, evidence prefix, context, headlines; scroll to the CoinGecko receipt. | Market cap, volume, liquidity, holders, headlines — and under each, the exact CoinGecko endpoint and fetch time. | **Every section shows its CoinGecko receipt** |
| 0:47–1:07 | **Safety** tab: verdict reasons, evidence hash, then **What flips this verdict**. BONK Top 10 at 40.3%: Caution, “Top 10 needs to fall 0.3 pts to 40.0% or below to clear Caution”, liquidity headroom, GT/dev/pool-age/sell-pressure rows. | The Safety tab is ThePasar's own verdict: mint and freeze, liquidity, top ten concentration, developer holding, GT score, pool age, sell pressure — one evidence hash. The margin card says what flips it: Bonk is 0.3 points from clearing Caution. | **Verdict + evidence hash + what flips this verdict** |
| 1:07–1:18 | Scroll to the evidence card; **Copy evidence proof** (“Evidence proof copied”), then **Download JSON**. Flash `thepasar-evidence-<mint>.json`: verdict, reasons, thresholds, margins, hash, receipts. Off camera, read `evidence_hash`. | Copy or download the proof: thresholds, margins, every CoinGecko receipt. No account data — just evidence anyone can verify. | **Exportable evidence proof JSON** |
| 1:18–1:27 | **Pools** tab: pool table, momentum by window. **Activity** tab: recent trades and top-trader empty state. | Pools, momentum across six windows, recent on-chain trades and top traders — the same receipt trail. | **Pools, momentum, live on-chain trades** |
| 1:27–1:41 | **Strategy** tab: deterministic signal rows (backtest, forecast, JEV, momentum), mode pill. **Prediction** tab: chart forecast odds. | Strategy and Prediction share one deterministic signal: backtest quality, forecast direction, J-E-V, momentum. The crowd doesn't vote here. The formula does. | **One deterministic signal. No black box.** |
| 1:41–1:51 | Close the dossier (**Esc**), click **View token** on the BONK Radar card (or **Chart**). Multi-token chart, forecast cone, Signal mode, **Chart brief**. | Watch it on the chart: live multi-token history, four forecast models from the same closed candles, and a plain-language brief. | **Watchlist chart + seeded forecasts + chart brief** |
| 1:51–2:00 | Top-left workspace **Pasar Watch / Solana long-tail** → **Add → Token**. **Recommended** tab: AI-ranked Solana list with **AI** / **CG top** badges and **Add** buttons. Then **Custom mint**, paste the TwoStrangers mint, **Add to watchlist**. Close and show the chart. | Add more tokens from the workspace: the AI-ranked Solana list, or Custom mint for any mint, one or many at once. | **Add tokens: AI-ranked list or any mint** |
| 2:00–2:13 | **Watchlist** in Manage: paste the Fartcoin mint, **Check token**; show the safety card, **Passed checks** / reasons. **Strategies** tab: **Add strategy** (TwoStrangers selected), price threshold `0.04`, Telegram on, save; show the saved strategy. | Check any mint before you buy: verdict, passed checks, reasons. Set a price threshold with Telegram on, and the edge checks it while your browser is closed. | **Rules run on the edge, not in your tab** |
| 2:13–2:24 | Open the deep link built from the downloaded hash: `https://watch.thepasar.com/?token=7jHGj…Fpump&view=safety&evidence=<64-hex>`. Show the address bar with `evidence=`, then **Safety** with the **Linked alert evidence** banner and, if present, **Live scan evidence:**. Hold 3–4 s. | The alert carries the rule, the verdict, and the evidence hash. Open its link, and the dossier pins that hash at the top of Safety. | **Alert link → pinned evidence hash → same dossier** |
| 2:24–2:36 | End card: ThePasar wordmark, `watch.thepasar.com`, Data by CoinGecko API line. | CoinGecko data. Server-side key. Every block traceable. Know what you are buying. ThePasar. | **watch.thepasar.com · Data by Coingecko API** |

Times are for the generated VO (~128 wpm) with 0.5 s gaps. If a line runs long,
trim words, do not raise the rate; never let the cut pass 2:40.

## Voiceover-only read (14 lines, ~2:22 at the generated pace)

> Everyone can buy a token in two seconds. Almost nobody can tell you what is
> inside it.
>
> This is ThePasar. Sign in with Privy, email or wallet, and your watchlist,
> rules, and signals follow your account.
>
> Live CoinGecko data flows through one Rust Cloudflare Worker, and ThePasar's
> safety core turns it into a verdict.
>
> Search any token by symbol or mint. Here's Bonk. Open the Radar dossier: one
> file, a receipt under every section.
>
> Market cap, volume, liquidity, holders, headlines — and under each, the exact
> CoinGecko endpoint and fetch time.
>
> The Safety tab is ThePasar's own verdict: mint and freeze, liquidity, top-10
> concentration, developer holding, GT score, pool age, sell pressure — one
> evidence hash. The margin card says what flips it: Bonk is 0.3 points from
> clearing Caution.
>
> Copy or download the proof: thresholds, margins, every CoinGecko receipt. No
> account data — just evidence anyone can verify.
>
> Pools, momentum across six windows, recent on-chain trades and top traders —
> the same receipt trail.
>
> Strategy and Prediction share one deterministic signal: backtest quality,
> forecast direction, JEV, momentum. The crowd doesn't vote here. The formula
> does.
>
> Watch it on the chart: live multi-token history, four forecast models from the
> same closed candles, and a plain-language brief.
>
> Add more tokens from the workspace: the AI-ranked Solana list, or Custom mint
> for any mint, one or many at once.
>
> Check any mint before you buy: verdict, passed checks, reasons. Set a price
> threshold with Telegram on, and the edge checks it while your browser is
> closed.
>
> The alert carries the rule, the verdict, and the evidence hash. Open its link,
> and the dossier pins that hash at the top of Safety.
>
> CoinGecko data. Server-side key. Every block traceable. Know what you are
> buying. ThePasar.

## Deep link

`evidence_hash` changes per fetch; that is expected. Only a 64-hex value
renders the banner; a shorter value is dropped silently.

```bash
# TwoStrangers proof JSON downloaded off camera
HASH=$(jq -r .evidence_hash thepasar-evidence-7jHG*.json)
echo "$HASH"   # must be 64 hex
open "https://watch.thepasar.com/?token=7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump&view=safety&evidence=$HASH"
```

Smoke-test fallback (BONK demo hash, 64 hex, verified live):

```
https://watch.thepasar.com/?token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&view=safety&evidence=cb225cde206ce288322e7112e0915ca565f40209066f414bdac8c2c2db9a9cae
```

Confirm **Linked alert evidence** before recording the beat. **Live scan
evidence:** is expected when the live hash differs.

## Voice (both cuts)

**Decision: male, `edge-tts` `en-US-GuyNeural` at rate −4%.** Free, no key,
deterministic. Respell only in the TTS input; captions keep the real spelling:

- `ThePasar` → `The Pah-sar`, `ThePasar's` → `The Pah-sar's`,
  `Pasar` → `Pah-sar`.
- `JEV` → `J. E. V.`, `GT` → `G.T.`, `AI-ranked` → `A.I.-ranked`,
  `top-10` → `top ten`.
- No "receipted": the line is "a receipt under every section".

One file per beat, with SRTs:

```bash
uvx edge-tts --voice en-US-GuyNeural --rate=-4% \
  --text "This is The Pah-sar. Sign in with Privy, email or wallet, and your watchlist, rules, and signals follow your account." \
  --write-media vo/02.mp3 --write-subtitles vo/02.srt
```

Keep the SRT phrase timing; rewrite `Pah-sar` → `ThePasar`, `J. E. V.` → `JEV`
before burning. Do not regenerate captions with a different aligner.

## Agent production (web)

1. **Record.** Playwright + system Chromium (`/usr/bin/chromium`),
   `recordVideo` at 1440×900, `deviceScaleFactor: 1`, 30 fps. One clip per
   beat; hold the last state 1 s; selector waits, no sleeps. Use the deployed
   app. If the signed-in session cannot be automated, attach to the
   already-signed-in tab over CDP and screencast it.
2. **Assemble.** Concatenate the clips in order; lay the 14 VO files at the
   table offsets; burn the rewritten SRT; master once:
   `loudnorm=I=-14:TP=-1.5:LRA=7` + `libx264 -crf 18 -pix_fmt yuv420p`.
3. **Verify.** Duration ≤2:40 (recorded: 2:36.2); the `evidence=` URL and
   **Linked alert evidence** banner readable at 100%; captions free of
   `Pah-sar`; no cursor over a number; no notification, terminal, `.env`, or
   keys; no inter-beat pause over 2 s (the 126 s of speech in 14 lines cannot
   fill 2:30 at ≤0.5 s gaps).
4. **Upload.** Public (YouTube/Loom/X), under 3 minutes; replace the README
   video link; paste the URL into the web Earn copy.

## Web X post (45s cut)

1. 0:00–0:06 Hook over the signed-out landing → Privy → Radar trending.
2. 0:06–0:16 More info on BONK; Overview + receipt.
3. 0:16–0:26 Safety: verdict, reasons, evidence hash, margin card.
4. 0:26–0:34 Strategy/Prediction signal card.
5. 0:34–0:40 Chart + Chart brief.
6. 0:40–0:45 End card: `watch.thepasar.com` + "Data by Coingecko API.
   Verdicts and scores are ThePasar's."

No Pasar Scan, no phone, no seal in the web post.

---

# Part 2 — Pasar Scan (mobile)

**Target:** 1:30–2:00, 1080×2400 (or 1440×3120), 30 fps, device frame or clean
screen capture. Separate repo/entry; track **Seeker Mobile Apps**.

**One-line pitch:** Pasar Scan runs the same safety core on Seeker, then seals
the verdict and evidence hash on Solana.

## Blocker (check first)

- No APK is checked in; `adb devices` is empty on this machine; the EAS token
  was rejected. Build a debug APK (`bunx expo run:android`) and use a Seeker or
  an emulator with a wallet app before recording.
- If no device/emulator: do **not** stage a seal. Submit code + screenshots and
  say the seal is unrecorded, or drop the mobile entry. A static marketing card
  is not a demo.

## Beats

| Time | On screen | Voiceover | Caption |
| --- | --- | --- | --- |
| 0:00–0:08 | App launch on Seeker. | Pasar Scan runs the same safety core on Seeker. | **Pasar Scan — safety in your pocket** |
| 0:08–0:20 | **Connect wallet** (MWA). | Connect your Seeker wallet over Mobile Wallet Adapter. | **MWA wallet connect** |
| 0:20–0:35 | Paste Fartcoin mint `9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump`; scan. | Paste any Solana mint. | **Any mint, one scan** |
| 0:35–1:00 | Safety card: verdict, passed checks, facts, evidence hash. | Verdict, passed checks, facts, and one evidence hash — the same Rust core as Pasar Watch. | **Same verdict, same hash** |
| 1:00–1:20 | **Seal check on Solana**. | Seal the check: the memo carries the mint, the verdict, and the evidence hash. | **Seal the verdict on Solana** |
| 1:20–1:35 | Wallet signature. | Sign with the wallet; the key never leaves the device. | **Signature from the wallet** |
| 1:35–1:50 | Solana Explorer transaction. | Open the transaction in Solana Explorer. | **On-chain memo, verifiable** |
| 1:50–2:00 | End card. | Data by CoinGecko API. Verdicts are ThePasar's. | **pasar.scan · Data by Coingecko API** |

## Production (mobile)

1. Build the APK; install on Seeker/emulator; fund the wallet for the memo fee.
2. Record with `adb shell screenrecord` (or `scrcpy --record`) at 1080×2400,
   30 fps; keep the wallet signature and Explorer tx in frame.
3. Voice: same male Guy; burn captions; master −14 LUFS, CRF 18.
4. Verify: real signature, real Explorer URL, evidence hash matches the card; no
   fake card.
5. Upload public; separate README + X post; track **Seeker Mobile Apps**.

## Mobile X post

> Pasar Scan runs the same Rust safety core on Seeker: paste a mint, read the
> verdict and evidence hash, then seal the check on Solana through Mobile Wallet
> Adapter. Data by @coingecko_api; verdicts are ThePasar's. @superteam

---

## Recording pitfalls (both cuts)

- Do not show `.env`, API keys, or devtools network headers.
- Let Radar trending, BONK quick search, and the **Recommended** list finish
  loading; no skeleton frames.
- **Custom mint** accepts one or several mints. Chart limit is 6; the account
  has 5 tokens (WIF, TRUMP, PENGU, Fartcoin, Bonk), so add **one**
  (TwoStrangers). Do not use TRUMP — it is already
  watched.
- Keep the receipt line visible at least once per section beat.
- If top-trader rows are empty, the app shows a readable one-line message; do
  not narrate it as an error.
- End on attribution: "Data by CoinGecko API. Verdicts and scores are
  ThePasar's, not CoinGecko's."
- The deep-link beat must show the full 64-hex `evidence=` value in the address
  bar, the **Linked alert evidence** banner, and **Live scan evidence:** when it
  differs.
- Do not claim the on-chain seal in the web cut. The mobile cut must show the
  real signature and Explorer transaction.
- `evidence_hash` is recomputed from live facts (including `observed_at`) on
  every fetch. Do not claim the live scan hash is byte-identical unless the
  reads share a snapshot.
- Check the export at 100% zoom: 12 px text must stay legible; CRF 18–20, not a
  400 kbps master.

## Upload steps (two entries)

1. **Web:** upload the web cut publicly; replace the README video link; post the
   web X draft; paste the URL into the web Earn copy; track Analytics
   (recommended) or Trading.
2. **Mobile:** split `apps/mobile` to its own repo; build/record; upload
   publicly; write the mobile README; post the mobile X draft; paste the URL
   into the mobile Earn copy; track Seeker Mobile Apps.
