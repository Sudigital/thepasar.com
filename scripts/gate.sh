#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
export RUSTFLAGS="-D warnings"

cargo fmt --all --check
cargo check --workspace --all-targets
cargo clippy --workspace --all-targets
cargo test -p thepasar-core -p thepasar-api
cargo build --workspace --target wasm32-unknown-unknown

bun install --frozen-lockfile
(
  cd apps/web
  bun run typecheck
  bun run test
  bun run build
)

(
  cd apps/mobile
  bun install --frozen-lockfile
  bun run test
  bunx tsc --noEmit
  bun run lint:check
  bun run format:check
)

node --check apps/ws/src/index.js
