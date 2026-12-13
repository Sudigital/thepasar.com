# TS BFF alongside the Rust data Worker

- **Status**: Superseded by 0003
- **Date**: 2026-12-13
- **Context**: The shipped API is a Rust Cloudflare Worker with Durable Object monitors. Pasar Watch needs Privy JWTs, Neon rows, OpenAI rationales, and Telegram delivery; the Rust Worker cannot use Neon Postgres directly, and Privy JWT verification is a poor fit for its wasm build.
- **Decision**: Keep the Rust Worker for Coingecko fetching, scan normalization, rule evaluation, and monitor alarms. Add `apps/app-api`, a Hono Worker on Cloudflare, that owns Privy verification, Neon data, Telegram, and OpenAI, and calls the Rust Worker's internal monitor routes with a shared secret. Both deploy with the same Cloudflare account.
- **Alternatives**: One Rust Worker with D1 (rejected: Privy JWT verification and the Neon environment are poor fits); a full axum + Neon port (rejected: needs a container host and rewrites the shipped Worker); one TS Worker for everything (rejected: discards the tested Rust core and monitor engine).
- **Consequences**: Two deployables and two secret sets; an internal secret and a webhook contract between them; one shared `ScanResult` shape. Rolling back is two `wrangler rollback` calls.
