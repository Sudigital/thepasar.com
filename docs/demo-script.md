# ThePasar demo video script

**Target:** 2:37, under 3 minutes, 1440×900, agent-generated voiceover +
burned-in captions. No human VO, no phone, no Seeker device.
**One-line pitch:** ThePasar turns a Solana long-tail token into an evidence
file you can read before you buy, then watches it for you.

> The checked-in `docs/pasar-watch-demo.mp4` is the 2:55 cut with voiceover and
> burned-in captions, recorded against the live build (`watch.thepasar.com`)
> from the signed-out landing page through Privy sign-in, the Explorer deep
> dive, the Telegram alert and deep link, and Pasar Scan. It predates the
> deployed `Linked alert evidence` banner — its deep-link beat lands on the
> Safety tab without that banner — so re-record it before publishing, and
> again after any UI deploy so the video keeps showing the live app.

## Review of the checked-in cut (2026-12-15)

Measured on `docs/pasar-watch-demo.mp4` (175 s, 1440×900, 30 fps, 11.6 MB):

- **Up to 2:18 the cut follows the script beat for beat:** landing → Privy →
  Explorer → BONK dossier → Safety/hash → proof export → Strategy/Prediction →
  chart → Add token → Check token/rule all appear in order.
- **The deep-link proof is missing.** At 2:22 the Telegram alert's link ends at
  `&view=safety`; no `&evidence=` is carried, so the **Linked alert evidence**
  banner never renders and the tap shows a dossier the alert cannot be tied to.
  The app accepts only a 64-hex evidence hash (`apps/web/src/lib/deep-link.ts`);
  a shorter value is dropped silently. Verified live 2026-12-15: the same URL
  with `&evidence=<64 hex>` renders **Linked alert evidence**, the pinned hash,
  and **Live scan evidence:** for the differing live scan.
- **The Solana seal is a still.** 2:33–2:45 is a marketing card around the
  safety screen: no Seal tap, no transaction signature, no Explorer link, while
  the VO claims it seals onchain. Without a device there is no honest way to
  show it, so the retake drops the claim rather than staging it.
- **Desktop Telegram shows a confirm dialog.** At 2:22 tapping the link raises
  the desktop **Open Link** dialog (CANCEL / OPEN) instead of landing on the
  dossier, so the "tap it" moment is a dialog, not a handoff.
- **41 s of the 175 s is silence** (15 gaps ≥1.2 s; the longest, 6.9 s, sits
  inside the Telegram beat at 2:26–2:33). The result reads as slides, not a
  demo, and wastes the 3-minute budget.
- **Voice:** male, median f0 118 Hz, 141 wpm, flat TTS cadence. It says "Paser"
  for ThePasar, "JV" for JEV, and "receded" for "receipted".
- **Mix is quiet:** −23.4 LUFS integrated, true peak −5.8 dBFS. Platforms
  normalize to ≈ −14 LUFS, so this entry plays back quieter than its neighbours.
- **Master is thin:** 399 kbps H.264 for 1440×900 UI text. Small type loses edge
  definition at that rate; export at CRF 18–20.
- **Not blocking:** the test account `test-3982@privy.io` and the alert's
  `12:25`/`12:30` timestamps are visible; both are fine for a demo.

## Why this cut wins

| Judging criterion | Where the script proves it |
| --- | --- |
| Useful next week | 0:00 landing → Privy sign-in → Explorer search → deep dive → workspace Add token (Recommended + Custom mint) → chart → rule → deep link back to Safety |
| CoinGecko drives the core | Explorer trending/search, deep dive receipts, recommendations, chart history, scan safety facts |
| Works end to end | One continuous run from `watch.thepasar.com` landing + sign-in; no slides, no mocks |
| Meaningful Solana use | On-chain mints, pools, holders, trades; Pasar Scan on Seeker runs the same verdict and evidence hash |
| Tight demo | 2:37, one story, every number tied to a visible receipt |
| Differentiator vs scanners | Verdict margin: deterministic distance to the next verdict band + exportable evidence proof JSON + a deep link that pins the evidence hash |

## Before the agent records

- Start **signed out** on the landing page at `https://watch.thepasar.com`
  (`Know what you're buying.` + evidence map). The Privy test account is
  `test-3982@privy.io`, confirmation code `499229`; the agent types both.
- Watchlist already contains Fartcoin, Bonk, and dogwifhat, and the account has
  no rules, strategies, or predictions, so the chart is populated when the
  sign-in finishes (chart limit is 6 tokens, so two slots stay free for the
  Add token beat).
- Copy these mints to the clipboard for the recording:
  - Fartcoin (for **Check token**): `9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump`
  - TwoStrangers (for **Custom mint**): `7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump`
  - Do not preload TwoStrangers or the Recommended token you plan to add
    (for example TRUMP), or the Add button will already say **Remove**.
- **No Telegram UI in this cut.** There is no phone or Telegram session for the
  agent, and a mocked card is worse than none. The handoff is exercised for
  real: open the **TwoStrangers** dossier once off camera, click **Download
  JSON**, and read `evidence_hash` from its proof file; then open
  `https://watch.thepasar.com/?token=7jHGj...Fpump&view=safety&evidence=<hash>`.
  The **Linked alert evidence** banner pins that hash; **Live scan evidence:**
  appears when the live hash differs. Put the real Telegram DM screenshot in
  the X post instead.
- **No Seeker capture.** The phone is a still (`docs/screenshots/03-demo-scan.png`,
  real device screen). Do not say "sealed" or show a signature that was not
  recorded; the seal stays in the README and the submission description. The VO
  for this beat claims only the shared verdict and evidence hash.
- Open the workspace menu once (top-left **Pasar Watch / Solana long-tail**)
  to confirm **Add → Token** opens **Add token** and the **Recommended** tab
  lists tokens with **AI** and **CG top** badges. Wait for the list to load
  before recording; the first paint shows skeleton rows.
- Confirm Explorer loads its trending pools, and that BONK quick-search returns
  results. Wait for the first load before recording.
- Close other tabs and notifications. Use a clean 1440×900 window at 100% zoom.
- Generate the VO with `edge-tts` (see **Voice**), one file per beat, before
  touching the screen recorder.

## Script

| Time | On screen | Voiceover | Caption / title card |
| --- | --- | --- | --- |
| 0:00–0:07 | Signed-out **landing**: `Know what you're buying.`, evidence-map schematic, Privy card. Slow scroll/hover across the evidence map. | Everyone can buy a token in two seconds. Almost nobody can tell you what's inside it. | **The long tail of Solana, read before you buy.** |
| 0:07–0:17 | Click **Continue with Privy**. Enter `test-3982@privy.io`, submit, type the six-digit code `499229`, and land on the signed-in workspace. | This is ThePasar. Sign in with Privy, email or wallet, and your watchlist, rules, and signals follow your account. | **Privy sign-in → your evidence workspace** |
| 0:17–0:26 | Click **Explorer** in the sidebar. Trending Solana tokens and pools; highlight the eyebrow, search bar, quick-search chips. | Live CoinGecko data flows through one Rust Cloudflare Worker, and ThePasar's safety core turns it into a verdict. | **Pasar Watch + Pasar Scan — one safety core** |
| 0:26–0:36 | Click **BONK** quick search. Results show matching tokens and pools. Click **Deep dive** on Bonk. | Search any token by symbol or mint. Here's Bonk. Open the Deep Dive: one dossier, a receipt under every section. | **Deep Dive: any Solana token, one evidence trail** |
| 0:36–0:45 | **Overview** tab: summary stats, GT verified, Caution badge, evidence prefix, context, headlines. Scroll to the CoinGecko receipt at the bottom. | Market cap, volume, liquidity, holders, headlines — and under each, the exact CoinGecko endpoint and fetch time. | **Every section shows its CoinGecko receipt** |
| 0:45–1:05 | **Safety** tab: verdict reasons, evidence hash, then scroll to the **What flips this verdict** card. Show BONK's Top 10 at 40.3%: Caution, “Top 10 needs to fall 0.3 pts to 40.0% or below to clear Caution”, liquidity headroom, GT score/developer holding/pool age/sell pressure rows. | The Safety tab is ThePasar's own verdict: mint and freeze, liquidity, top ten concentration, developer holding, GT score, pool age, sell pressure — one evidence hash. The margin card says what flips it: Bonk is 0.3 points from clearing Caution. | **Verdict + evidence hash + what flips this verdict** |
| 1:05–1:16 | Scroll back to the evidence card; click **Copy evidence proof** (show “Evidence proof copied”), then **Download JSON**. Flash the downloaded `thepasar-evidence-<mint>.json` with verdict, reasons, thresholds, margins, evidence hash, and receipts. Off camera, read `evidence_hash` from the file. | Copy or download the proof: thresholds, margins, every CoinGecko receipt. No account data — just evidence anyone can verify. | **Exportable evidence proof JSON** |
| 1:16–1:24 | **Pools** tab: pool table and momentum by window. Then **Activity** tab: recent trades and clean empty state for top traders. | Pools, momentum across six windows, recent on-chain trades and top traders — the same receipt trail. | **Pools, momentum, and live on-chain trades** |
| 1:24–1:38 | **Strategy** tab: deterministic token signal rows (backtest, forecast, JEV, momentum), mode pill. Then **Prediction** tab: chart forecast odds. | Strategy and Prediction share one deterministic signal: backtest quality, forecast direction, J-E-V, momentum. The crowd doesn't vote here. The formula does. | **One deterministic signal. No black box.** |
| 1:38–1:47 | Close the dossier (**Esc**), then click **View Bonk on chart** on the BONK Explorer card (or **Chart** in the sidebar) to open the **Watchlist chart**. Show multi-token chart, forecast cone, Signal mode, and the **Chart brief** panel. | Watch it on the chart: live multi-token history, four forecast models from the same closed candles, and a plain-language brief. | **Watchlist chart + seeded forecasts + chart brief** |
| 1:47–1:56 | Click the top-left workspace button **Pasar Watch / Solana long-tail** → **Add → Token**. **Recommended** tab loads the AI-ranked Solana top list with **AI** / **CG top** badges and **Add** buttons. Click **Add** on one token not yet watched (for example TRUMP). Then click **Custom mint** and paste the TwoStrangers mint; click **Add to watchlist**. Close the dialog and show the chart with the new tokens. | Add more tokens from the workspace: the AI-ranked Solana list, or Custom mint for any mint, one or many at once. | **Add tokens: AI-ranked list or any mint** |
| 1:56–2:08 | Open **Watchlist** in Manage. Paste the Fartcoin mint, click **Check token**. Show the safety card and **Passed checks** / reasons. Then open the **Strategies** tab, click **Add strategy** (TwoStrangers is selected), set the price threshold to `0.04` with Telegram on, and save; show the saved strategy. | Check any mint before you buy: verdict, passed checks, reasons. Set a price threshold with Telegram on, and the edge checks it while your browser is closed. | **Rules run on the edge, not in your tab** |
| 2:08–2:18 | Open the deep link built from the downloaded hash: `https://watch.thepasar.com/?token=<mint>&view=safety&evidence=<64-hex>`. Show the address bar with `evidence=`, then the **Safety** tab with the **Linked alert evidence** banner and, if present, **Live scan evidence:**. Hold 3–4 s. | The alert carries the rule, the verdict, and the evidence hash. Open its link, and the dossier pins that hash at the top of Safety. | **Alert link → pinned evidence hash → same dossier** |
| 2:18–2:26 | Still: `docs/screenshots/03-demo-scan.png` in a clean phone frame, titled **Pasar Scan**; verdict, passed checks, evidence hash. No seal tap, no signature. | Pasar Scan runs the same safety core on Seeker: the verdict, the passed checks, and the evidence hash. | **Pasar Scan — the same verdict on Seeker** |
| 2:26–2:37 | End card: ThePasar wordmark, `watch.thepasar.com`, Data by CoinGecko API line. | CoinGecko data. Server-side key. Every block traceable. Know what you are buying. ThePasar. | **watch.thepasar.com · Data by Coingecko API** |

Times are for the generated VO (~128 wpm) with 0.5 s gaps. If a line runs long,
trim words, do not raise the rate; never let the cut pass 2:55.

## Voiceover-only read (2:29 at the generated pace)

> Everyone can buy a token in two seconds. Almost nobody can tell you what is
> inside it.
>
> This is ThePasar. Sign in with Privy, email or wallet, and your watchlist,
> rules, and signals follow your account.
>
> Live CoinGecko data flows through one Rust Cloudflare Worker, and ThePasar's
> safety core turns it into a verdict.
>
> Search any token by symbol or mint. Here's Bonk. Open the Deep Dive: one
> dossier, a receipt under every section.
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
> Pasar Scan runs the same safety core on Seeker: the verdict, the passed
> checks, and the evidence hash.
>
> CoinGecko data. Server-side key. Every block traceable. Know what you are
> buying. ThePasar.

## Voice (agent-generated, female)

**Decision: female, `edge-tts` `en-US-AriaNeural` at rate −4%.** Free, no key,
deterministic, and it renders the brand correctly with the respelling below.
Measured on the 15 lines: 149.4 s of speech → 2:37 with 0.5 s gaps.

Respell only in the TTS input; captions keep the real spelling:

- `ThePasar` → `The Pah-sar`, `ThePasar's` → `The Pah-sar's`,
  `Pasar Scan` → `Pah-sar Scan`. With this spelling the ASR no longer returns
  "PASER"; the track reads as "PASAR".
- `JEV` → `J. E. V.`, `GT` → `G.T.`, `AI-ranked` → `A.I.-ranked`,
  `top-10` → `top ten`.
- No "receipted". The line is "a receipt under every section".

One file per beat, with subtitles for the caption pass:

```bash
uvx edge-tts --voice en-US-AriaNeural --rate=-4% \
  --text "This is The Pah-sar. Sign in with Privy, email or wallet, and your watchlist, rules, and signals follow your account." \
  --write-media vo/02.mp3 --write-subtitles vo/02.srt
```

`edge-tts` splits the SRT at natural phrase boundaries. Keep that timing, and
rewrite the cue text (`Pah-sar` → `ThePasar`, `J. E. V.` → `JEV`) before burning.
Do not regenerate captions with a different aligner; drift against the VO is
worse than plain phrase cues.

If Aria sounds too newsy, test `en-US-EmmaMultilingualNeural` with the same
respellings before committing; its default read of the brand was worse. Do not
use the "cute" voices (`Ana`) or any voice that lifts at the end of a sentence;
this is an audit, not an ad.

## Agent production

1. **Record the screen.** Playwright with system Chromium, `recordVideo` at
   1440×900, `deviceScaleFactor: 1`, 30 fps. Drive one clip per beat, hold the
   last state 1 s, then cut to the VO. Use the deployed app, not `localhost`,
   so the recording matches what judges open. If the signed-in session cannot be
   automated, attach to the already-signed-in tab over CDP and screencast it
   instead of signing in again.
2. **Build the deep link.** From the **TwoStrangers** proof JSON downloaded off
   camera:
   `HASH=$(jq -r .evidence_hash thepasar-evidence-7jHG*.json)` then open
   `https://watch.thepasar.com/?token=7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump&view=safety&evidence=$HASH`.
   Confirm the banner text **Linked alert evidence** before recording the beat;
   a hash shorter than 64 hex renders no banner.
3. **Assemble.** Concatenate the per-beat clips in order, lay the 15 VO files at
   the table offsets, burn the rewritten SRT, then master once:
   `loudnorm=I=-14:TP=-1.5:LRA=7` and `libx264 -crf 18 -pix_fmt yuv420p`.
4. **Check the result.** Duration ≤2:55, the `evidence=` URL and banner readable
   at 100%, caption text free of `Pah-sar`, no cursor parked over a number, no
   notification, no terminal.

## 45-second cut for X

1. 0:00–0:06 Hook over the signed-out landing — sign in with Privy, then Explorer trending: "Everyone can buy a token in two seconds. Nobody tells you what's inside it."
2. 0:06–0:16 Open Deep Dive on BONK; flash Overview + receipt.
3. 0:16–0:26 Safety tab: verdict, reasons, evidence hash.
4. 0:26–0:34 Strategy/Prediction signal card: Avoid 44, deterministic inputs.
5. 0:34–0:40 Chart + Chart brief.
6. 0:40–0:45 End card: `watch.thepasar.com` + "Data by Coingecko API. Verdicts and scores are ThePasar's."
- Optional 3-second insert after step 5: workspace → **Add → Token**, flash
  **Recommended** list and **Custom mint** tab.

## Recording pitfalls

- Do not show `.env`, API keys, or the browser devtools network headers.
- Let the Explorer trending load, BONK quick search resolve, and the
  **Recommended** list finish loading before recording; no skeleton frames in
  the final cut.
- The **Custom mint** tab accepts one or several mints (new lines or commas).
  Use a mint not already on the chart. Chart limit is 6; if you pre-added more
  than 3 tokens, remove one before recording the Add token beat.
- Keep the receipt line visible at least once per section beat. That is the
  provenance proof judges look for.
- If CoinGecko returns no top-trader rows for a token, the app now shows a
  readable one-line message; do not narrate it as an error.
- End on attribution: "Data by CoinGecko API. Verdicts and scores are
  ThePasar's, not CoinGecko's."
- The deep-link beat must show the full 64-hex `evidence=` value in the address
  bar, the **Linked alert evidence** banner, and **Live scan evidence:** when it
  differs. Only 64 hex renders the banner; a shorter value is silently ignored.
- No Telegram UI in this cut. If a real DM card is added later, its full 64-hex
  hash must match the banner; do not splice a card whose prefix cannot match.
- Do not claim the on-chain seal. The still is a product screenshot, not a
  transaction; the seal is covered in the README and submission description.
- `evidence_hash` is recomputed from the live token facts (including
  `observed_at`) on every fetch. Do not claim the live scan hash is
  byte-identical unless the reads share a snapshot.
- Check the export at 100% zoom before uploading: 12 px text must stay legible;
  CRF 18–20, not a 400 kbps master.

## Upload steps

1. Upload the recording publicly (YouTube, Loom, or X), under 3 minutes.
2. Replace the README video link with the public URL.
3. Post the draft in `docs/x-post.md` and tag `@coingecko_api` and `@superteam`.
4. Paste the posted X URL into `README.md`.
