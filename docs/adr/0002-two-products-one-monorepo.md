# Two distinct products in one monorepo

- **Status**: Accepted
- **Date**: 2026-12-13
- **Context**: The Long Tail rules allow one project per track; a team may enter several tracks with different projects. The repo must submit a Consumer web app and a Seeker mobile app within roughly two and a half days.
- **Decision**: Ship Pasar Watch (Consumer: web + Telegram multi-address watchlist) and Pasar Scan (Seeker: native Android scan + MWA memo) as distinct products in one repo. They share only the Coingecko proxy and safety logic; each has its own README, live link or APK, and product job.
- **Alternatives**: One product entered in both tracks (rejected: the rules exclude it); two separate repos (rejected: duplicates the proxy and safety core for no benefit in the window).
- **Consequences**: The root README must not present the two as one app; each submission points to its own README. Shared infrastructure remains visible, so the distinct jobs and READMEs are the compliance evidence.
