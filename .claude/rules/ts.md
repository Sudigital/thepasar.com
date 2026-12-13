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

Workspace: `apps/web` (Vite + React + Tailwind + shadcn/ui). The repo has no
separate linter or formatter; TypeScript, Vitest, and the production build are
the gate. Delete this note and add lint/format rows when those tools are
introduced.

| Step | Command |
| --- | --- |
| Narrow test | `cd apps/web && bun run test` |
| Typecheck | `cd apps/web && bun run typecheck` |
| Build | `cd apps/web && bun run build` |

All three pass only at zero errors and zero warnings. Vite bundle-size warnings
are failures: fix the cause rather than raising `chunkSizeWarningLimit`.
