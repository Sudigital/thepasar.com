---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.js"
  - "**/*.jsx"
  - "**/*.mjs"
  - "**/*.cjs"
  - "**/package.json"
  - "**/tsconfig*.json"
---

# TypeScript / Bun gate

Workspaces: `apps/web` (Vite + React + Tailwind + shadcn/ui) and `apps/mobile`
(Expo + React Native + Tamagui). Run only the table for the workspace the change
touches. The web app has no linter or formatter; the mobile app does.

### Web

| Step | Command |
| --- | --- |
| Narrow test | `cd apps/web && bun run test` |
| Typecheck | `cd apps/web && bun run typecheck` |
| Build | `cd apps/web && bun run build` |

### Mobile

| Step | Command |
| --- | --- |
| Narrow test | `cd apps/mobile && bun test src` |
| Typecheck | `cd apps/mobile && bunx tsc --noEmit` |
| Lint | `cd apps/mobile && bun run lint:check` |
| Format check | `cd apps/mobile && bun run format:check` |
| Build | `cd apps/mobile && bun run build` |

Every step passes only at zero errors and zero warnings. Vite bundle-size
warnings are failures: fix the cause rather than raising `chunkSizeWarningLimit`.
