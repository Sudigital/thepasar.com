# ADR 0005 - Tamagui default UI for Pasar Scan

- **Status**: Accepted
- **Date**: 2026-12-14
- **Context**: Pasar Scan used a bespoke high-vis placard language (ADR 0004) while Pasar Watch's web app already had the shared design system. The owner asked for one language and for Tamagui defaults, not a second custom design system built on HeroUI/Uniwind.
- **Decision**: Use Tamagui's default v6 config, `dark` theme, and components, arranged like the `apps/web` screens: the scan safety card, Activity ledger, Settings, Wallet, and Wallet lab. Remove the custom HeroUI/Uniwind shell, high-vis tokens, Barlow/Geist fonts, light theme, and theme switcher. Keep the SIWS and seal fixes.
- **Alternatives**: Keep the high-vis placard (rejected by the owner); keep the HeroUI custom shell (removed); port only the web palette onto the custom shell (rejected as another custom language).
- **Consequences**: Mobile follows Tamagui defaults and the web remains the screen/layout reference. Future UI work uses Tamagui. The app is dark (`dark`) only; the theme switcher and light mode are gone.
