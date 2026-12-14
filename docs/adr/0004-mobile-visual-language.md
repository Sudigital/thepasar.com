# ADR 0004 - Mobile visual language: hazard placard on the Pasar palette

- **Status**: Superseded by 0005
- **Date**: 2026-12-14
- **Context**: Pasar Scan shipped from the expo-kit-wallet template with zinc cards, Expo-blue accents, and demo chrome, so the safety verdict read as a template artifact. ADR 0002 keeps Pasar Watch and Pasar Scan as distinct products; Scan is a pocket safety check, not a trading desk.
- **Decision**: Use a high-vis inspection-placard language on the shared Pasar palette: pine `#0A1512`, gold `#F2B544`, bone `#F5EFE4`, logo teal `#419873`, and the web verdict tokens. One hazard band and the verdict placard carry the signal; actions are solid gold; caution shares gold and is separated by the striped placard, icon, and label. Barlow Condensed sets placards, Barlow sets body, JetBrains Mono sets addresses, hashes, and metrics. Light and dark both ship. Domain terms stay Scan, Safety card, Verdict, Seal.
- **Alternatives**: Extend the Pasar Watch terminal identity to mobile (rejected: collapses the two product jobs and reads as a desktop app); generic safety-yellow/black signage (rejected: overwrites the brand and over-signals); keep the template and restyle cards (rejected: the verdict stays secondary).
- **Consequences**: The mobile needs custom placard/report primitives and three font families; icon, splash, contrast, and reduced-motion checks become part of the design proof. The palette is generated from the same tokens as the web, so a brand change is one edit.
