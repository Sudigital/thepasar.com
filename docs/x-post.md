# X post drafts

Two entries, two posts. Never mix them: the web post never mentions Pasar Scan, a
phone, MWA, or an on-chain seal; the mobile post owns those claims and has its
own video. Attach the demo video and 2–3 screenshots to both, tag
`@coingecko_api` and `@superteam` in both.

## Pasar Watch (web) — the Trading & Financial Markets entry

Video: `docs/pasar-watch-demo.mp4` (2:36), hosted at
`https://dev.thepasar-web.pages.dev/pasar-watch-demo.mp4`.

### Main post (276 of 280)

> Anyone can buy a Solana token in two seconds. Very few can say what is inside
> it. ThePasar turns any long-tail mint into an evidence file: CoinGecko call and
> fetch time under every section, a verdict, one hash alert links pin.
> watch.thepasar.com @coingecko_api @superteam

### Thread

1/ **The dossier is the product.** Overview, Safety, Pools, Activity, Strategy,
Prediction. Under every section sits the CoinGecko endpoint and fetch time that
fed it, so a claim traces to the call behind it. Verdicts are ThePasar's; data is
Coingecko's.

2/ **Safety is one Rust core.** Threshold rules turn the data into a verdict,
the distance to the next band, and a single evidence hash over the inputs. Export
the proof JSON. No number on the card is sourceless.

3/ **Alerts pin the evidence.** A rule fires in Telegram with a deep link
carrying the hash; the dossier opens pinned to the hash that fired. Refresh
and the live scan may differ — both are shown, labeled.

4/ **Try it without an account.** Read-only demo for Fartcoin, Bonk and
dogwifhat. Sign in with Privy for Radar, Add token (AI-ranked list or Custom
mint), and 1m charts. Built 1–15 Dec for Long Tail.

## Pasar Scan (Seeker) — the mobile entry

Do not post until the mobile cut exists: no APK is checked in and no device is
attached (see `docs/demo-script.md` Part 2). The seal claim needs device capture;
a static card is not a demo.

### Main post (draft)

> Pasar Scan runs the same Rust safety core on Seeker: paste any Solana mint,
> get the verdict, the passed checks, and one evidence hash — then seal the
> verdict on Solana with the Mobile Wallet Adapter.
> @coingecko_api @superteam

## How this compares with the other Long Tail entries

Observed 15 Dec 2026 from public repos and posts; their claims are theirs.

| Entry seen | What their post leads with | What this post adds |
| --- | --- | --- |
| `longtail-scout` (AI Agents) | "Auditable score": every point a named component, plus mint/freeze/top-10 RPC checks | The same transparency, but the receipt sits under each section and one hash binds alert → dossier → proof JSON |
| `tailscout` (AI Agents) | An agent that scouts the tail | A product a trader reads, not an agent transcript |
| `CashRun`, fair-price guard (Trading) | A write-up of one method | A working app, a 2:36 demo, and a repo a judge can run |

The pattern in the field: agent-first framing or article-led entries. ThePasar's
post leads with the receipt — the one thing a price screen cannot fake.

## Before posting

- [x] The video is under 3 minutes and shows the `Linked alert evidence` banner
      on the deep-link beat.
- [ ] The video link is public (YouTube unlisted, Loom, or X; X caps at 2:20). If
      X refuses the 2:36 attachment, post the YouTube link at the top of reply 1
      and pin the thread.
- [x] The web post names no Pasar Scan, phone, MWA, or seal.
- [ ] Both `@coingecko_api` and `@superteam` are tagged.
- [ ] The posted tweet URL goes into `README.md` **Live** and into the Earn copy's
      `<posted web tweet URL>`.
