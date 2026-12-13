---
paths:
  - "**/*.rs"
  - "**/Cargo.toml"
  - "**/Cargo.lock"
---

# Rust / Cargo gate

Workspace: `apps/api` (Cloudflare Worker, wasm32) and `crates/core`
(native-testable domain logic). The gate passes only at zero errors and zero
warnings.

| Step | Command |
| --- | --- |
| Narrow test | `RUSTFLAGS="-D warnings" cargo test -p thepasar-core` |
| Typecheck | `RUSTFLAGS="-D warnings" cargo check --workspace --all-targets` |
| Lint | `cargo clippy --workspace --all-targets -- -D warnings` |
| Format | `cargo fmt --all` |
| Format check | `cargo fmt --all --check` |
| Build | `RUSTFLAGS="-D warnings" cargo build --workspace --target wasm32-unknown-unknown` |

`apps/api` has no Rust tests of its own; its behavior is covered by the
`thepasar-core` unit tests plus the Worker build. The deploy artifact build is
`worker-build --release` in `apps/api`; run it when a change touches the Worker
runtime.
