# ThePasar demo video script

**Target:** 2:55, under 3 minutes, 1440×900, voiceover + burned-in captions.
**One-line pitch:** ThePasar turns a Solana long-tail token into an evidence
file you can read before you buy, then watches it for you.

> The checked-in `docs/pasar-watch-demo.mp4` is the 2:55 cut with voiceover and
> burned-in captions, recorded against the live build (`watch.thepasar.com`)
> from the signed-out landing page through Privy sign-in, the Explorer deep
> dive, the Telegram alert and deep link, and Pasar Scan. It predates the
> deployed `Linked alert evidence` banner — its deep-link beat lands on the
> Safety tab without that banner — so re-record it before publishing, and
> again after any UI deploy so the video keeps showing the live app.

## Why this cut wins

| Judging criterion | Where the script proves it |
| --- | --- |
| Useful next week | 0:00 landing → Privy sign-in → Explorer search → deep dive → workspace Add token (Recommended + Custom mint) → chart → rule → Telegram alert → deep link back to Safety |
| CoinGecko drives the core | Explorer trending/search, deep dive receipts, recommendations, chart history, scan safety facts |
| Works end to end | One continuous run from `watch.thepasar.com` landing + sign-in; no slides, no mocks |
| Meaningful Solana use | On-chain mints, pools, holders, trades; Pasar Scan MWA memo seal |
| Tight demo | 2:55, one story, every number tied to a visible receipt |
| Differentiator vs scanners | Verdict margin: deterministic distance to the next verdict band + exportable evidence proof JSON + Telegram alert with tappable deep link |

## Before you hit record

- Start **signed out** on the landing page at `https://watch.thepasar.com`
  (`Know what you're buying.` + evidence map). Have the Privy test account
  ready: email `test-3982@privy.io`, confirmation code `499229`. The sign-in
  beat clicks **Continue with Privy**, enters the email, then the six-digit
  code, and lands on the workspace.
- Watchlist already contains Fartcoin, Bonk, and dogwifhat, and the account has
  no rules, strategies, or predictions, so the chart is populated when the
  sign-in finishes (chart limit is 6 tokens, so two slots stay free for the
  Add token beat).
- Copy these mints to your clipboard for the recording:
  - Fartcoin (for **Check token**): `9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump`
  - TwoStrangers (for **Custom mint**): `7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump`
  - Do not preload TwoStrangers or the Recommended token you plan to add
    (for example TRUMP), or the Add button will already say **Remove**.
- Link Telegram to the DM bot **AIxTHEPASAR** (`@thepasarbot`) and keep the
  chat open beside the browser. Confirm the account is linked and that
  **Send test alert** in the Telegram dialog (or a fired rule) posts the
  formatted `Pasar Watch: rule matched` card with `Open in Pasar Watch →`.
  The alert's deep link is
  `https://watch.thepasar.com/?token=<mint>&view=safety&evidence=<hash>`;
  tapping it must land on the Deep Dive **Safety** tab, whose **Linked alert
  evidence** banner shows that exact hash. The live scan below may show a
  different hash after refreshing; the banner labels it **Live scan evidence**.
- Open the workspace menu once (top-left **Pasar Watch / Solana long-tail**)
  to confirm **Add → Token** opens **Add token** and the **Recommended** tab
  lists tokens with **AI** and **CG top** badges. Wait for the list to load
  before recording; the first paint shows skeleton rows.
- Confirm Explorer loads its trending pools, and that BONK quick-search returns
  results. Wait for the first load before recording.
- Close other tabs and notifications. Use a clean 1440×900 window.
- Have Pasar Scan open on the Seeker/Android device, wallet connected, on the
  scan screen.
- Have `docs/x-post.md` ready so the post goes out right after upload.

## Script

| Time | On screen | Voiceover | Caption / title card |
| --- | --- | --- | --- |
| 0:00–0:07 | Signed-out **landing**: `Know what you're buying.`, evidence-map schematic, Privy card. Slow scroll/hover across the evidence map. | Everyone can buy a token in two seconds. Almost nobody can tell you what is inside it. | **The long tail of Solana, read before you buy.** |
| 0:07–0:17 | Click **Continue with Privy**. Enter `test-3982@privy.io`, submit, type the six-digit code `499229`, and land on the signed-in workspace. | This is ThePasar. Sign in with Privy — email or wallet — and your watchlist, rules, and signals stay tied to your account. | **Privy sign-in → your evidence workspace** |
| 0:17–0:25 | Click **Explorer** in the sidebar. Trending Solana tokens and pools; highlight the eyebrow, search bar, quick-search chips. | Live CoinGecko data comes through one Rust Cloudflare Worker, and ThePasar's safety core turns it into a verdict. | **ThePasar — Pasar Watch + Pasar Scan** |
| 0:25–0:36 | Click **BONK** quick search. Results show matching tokens and pools. Click **Deep dive** on Bonk. | Search any Solana token by symbol, or paste the mint. Here is Bonk. Open the Deep Dive: one dossier, every section receipted. | **Deep Dive Explorer: any Solana token, one evidence trail** |
| 0:36–0:47 | **Overview** tab: summary stats, GT verified, Caution badge, evidence prefix, context, market detail, headlines. Scroll to the CoinGecko receipt at the bottom. | Market cap, volume, liquidity, holders, context and headlines. Under every section: the exact CoinGecko endpoint and the time it was fetched. | **Every section shows its CoinGecko receipt** |
| 0:47–1:07 | **Safety** tab: verdict reasons, evidence hash, then scroll to the **What flips this verdict** card. Show BONK's Top 10 at 40.3%: Caution, “Top 10 needs to fall 0.3 pts to 40.0% or below to clear Caution”, liquidity headroom before Caution, GT score/developer holding/pool age/sell pressure rows. | The Safety tab is ThePasar's own verdict: mint and freeze, liquidity, top-10 concentration, developer holding, GT score, pool age, sell pressure — hashed into one evidence hash. And the margin card says exactly what flips it: Bonk is 0.3 points from clearing Caution. | **Verdict + evidence hash + what flips this verdict** |
| 1:07–1:17 | Scroll back to the evidence card; click **Copy evidence proof** (show “Evidence proof copied”), then **Download JSON**. Flash the downloaded `thepasar-evidence-<mint>.json` with verdict, reasons, thresholds, margins, evidence hash, and receipts. | Copy or download the evidence proof with thresholds, margins, and every CoinGecko receipt. No account data — just evidence anyone can verify. | **Exportable evidence proof JSON** |
| 1:17–1:27 | **Pools** tab: pool table and momentum by window. Then **Activity** tab: recent trades and clean empty state for top traders. | Pools, momentum across six windows, recent on-chain trades and top traders. The same evidence, the same receipt trail. | **Pools, momentum windows, and live on-chain trades** |
| 1:27–1:40 | **Strategy** tab: deterministic token signal rows (backtest, forecast, JEV, momentum), mode pill. Then **Prediction** tab: chart forecast odds. | Strategy and Prediction share one deterministic token signal: backtest quality, forecast direction, JEV, and momentum. The crowd does not vote here — the formula does. | **One deterministic signal. No black box.** |
| 1:40–1:50 | Close the dossier (**Esc**), then click **View Bonk on chart** on the BONK Explorer card (or **Chart** in the sidebar) to open the **Watchlist chart**. Show multi-token chart, forecast cone, Signal mode, and the **Chart brief** panel. | Watch it on the chart: live multi-token history, four forecast models drawn from the same closed candles, and a plain-language chart brief. | **Watchlist chart + seeded forecasts + chart brief** |
| 1:50–2:04 | Click the top-left workspace button **Pasar Watch / Solana long-tail** → **Add → Token**. **Recommended** tab loads the AI-ranked Solana top list with **AI** / **CG top** badges and **Add** buttons. Click **Add** on one token not yet watched (for example TRUMP). Then click **Custom mint** and paste the TwoStrangers mint; click **Add to watchlist**. Close the dialog and show the chart with the new tokens. | Add more tokens straight from the workspace. Pick from the AI-ranked Solana top list, or open Custom mint and paste any Solana mint — one or many at once. The chart updates instantly. | **Add tokens: AI-ranked list or any mint** |
| 2:04–2:18 | Open **Watchlist** in Manage. Paste the Fartcoin mint, click **Check token**. Show the safety card and **Passed checks** / reasons. Then open the **Strategies** tab, click **Add strategy** (TwoStrangers is selected), set the price threshold to `0.04` with Telegram on, and save; show the saved strategy. | Scan any mint before you buy: ThePasar verdict, passed checks, and reasons. Set a threshold with Telegram on, and the edge checks it while your browser is closed. | **Rules run on the edge, not in your tab** |
| 2:18–2:33 | Cut to the **Telegram DM from AIxTHEPASAR**: the real `Pasar Watch: rule matched` card for `$TWO` (TwoStrangers) with rule vs actual, Safety verdict/reason, price/24h/liquidity, evidence hash, attribution, and tappable **Open in Pasar Watch →**. Tap it; the browser lands on `https://watch.thepasar.com/?token=<mint>&view=safety&evidence=<hash>` with the verdict and the alert's evidence hash in the **Linked alert evidence** banner on the **Safety** tab. | The alert lands in Telegram with the rule, the safety verdict, and the evidence hash. Tap it, and the same dossier opens on the Safety tab with the alert's evidence hash pinned at the top. | **Telegram alert → tappable deep link → same evidence dossier.** |
| 2:33–2:45 | Cut to Pasar Scan on Seeker: scan the mint, show the safety card, tap **Seal**, show the transaction signature / Solana Explorer link. | The same safety core ships to Seeker. Pasar Scan reads the card and seals the verdict and evidence hash on Solana through Mobile Wallet Adapter. | **Pasar Scan — Seeker + on-chain memo seal** |
| 2:45–2:55 | End card: ThePasar wordmark, `watch.thepasar.com`, Data by CoinGecko API line. | CoinGecko data. Server-side key. Every block traceable. Know what you are buying. ThePasar. | **watch.thepasar.com · Data by Coingecko API** |

## Voiceover-only read (≈ 315 words, 2:44 at 115 wpm)

> Everyone can buy a token in two seconds. Almost nobody can tell you what is
> inside it. This is ThePasar. Sign in with Privy — email or wallet — and your
> watchlist, rules, and signals stay tied to your account.
>
> Live CoinGecko data comes through one Rust Cloudflare Worker, and ThePasar's
> safety core turns it into a verdict. Search any Solana token by symbol, or
> paste the mint. Here is Bonk. Open the Deep Dive: one dossier, every section
> receipted.
>
> Market cap, volume, liquidity, holders, context and headlines. Under every
> section: the exact CoinGecko endpoint and the time it was fetched. The Safety
> tab is ThePasar's own verdict: mint and freeze, liquidity, top-10
> concentration, developer holding, GT score, pool age, sell pressure — hashed
> into one evidence hash. And the margin card says exactly what flips it: Bonk
> is 0.3 points from clearing Caution. Copy or download the evidence proof with
> thresholds, margins, and every CoinGecko receipt. No account data — just
> evidence anyone can verify.
>
> Pools, momentum across six windows, recent on-chain trades and top traders.
> The same evidence, the same receipt trail. Strategy and Prediction share one
> deterministic token signal: backtest quality, forecast direction, JEV, and
> momentum. The crowd does not vote here — the formula does. Watch it on the
> chart: live multi-token history, four forecast models drawn from the same
> closed candles, and a plain-language chart brief.
>
> Add more tokens straight from the workspace. Pick from the AI-ranked Solana
> top list, or open Custom mint and paste any Solana mint — one or many at once.
> The chart updates instantly.
>
> Scan any mint before you buy: ThePasar verdict, passed checks, and reasons.
> Set a threshold with Telegram on, and the edge checks it while your browser
> is closed. The alert lands in Telegram with the rule, the safety verdict, and
> the evidence hash. Tap it, and the same dossier opens on the Safety tab.
>
> The same safety core ships to Seeker. Pasar Scan reads the card and seals the
> verdict and evidence hash on Solana through Mobile Wallet Adapter.
>
> CoinGecko data. Server-side key. Every block traceable. Know what you are
> buying. ThePasar.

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
- The Telegram beat must show the real DM from **AIxTHEPASAR** with rendered
  HTML (no raw `&lt;`/tags), the alert's evidence hash pinned in the app, and
  the tappable **Open in Pasar Watch →** link. Tapping it must land on
  `watch.thepasar.com/?token=<mint>&view=safety&evidence=<hash>` with the
  **Safety** tab active; the **Linked alert evidence** banner shows the alert's
  hash, and the live scan hash is labelled separately when it differs.
- The sign-in beat starts signed out on the landing page; keep the Privy test
  account ready and never show `.env` or API keys.
- `evidence_hash` is recomputed from the live token facts (including
  `observed_at`) on every fetch. The alert's hash is carried in the link and
  pinned in the **Linked alert evidence** banner; the live scan hash is shown
  separately when it differs. Do not claim the live scan hash is byte-identical
  unless the reads share a snapshot.

## Upload steps

1. Upload the recording publicly (YouTube, Loom, or X), under 3 minutes.
2. Replace the README video link with the public URL.
3. Post the draft in `docs/x-post.md` and tag `@coingecko_api` and `@superteam`.
4. Paste the posted X URL into `README.md`.
