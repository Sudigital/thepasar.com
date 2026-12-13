//! Pure domain logic shared by the Worker and its tests.
//!
//! The crate deliberately has no Cloudflare or network dependencies so it can be
//! compiled and tested on the host as well as to `wasm32-unknown-unknown`.

pub mod market;
pub mod monitor;
pub mod rules;

pub use market::{
    normalize_asset, normalize_currency, parse_simple_price, IdentifierError, MarketSnapshot,
    SnapshotError,
};
pub use monitor::{
    MonitorConfig, MonitorError, MonitorSpec, MonitorState, MonitorStatus, DEFAULT_INTERVAL_SECS,
    MAX_INTERVAL_SECS, MIN_INTERVAL_SECS,
};
pub use rules::{evaluate, validate, RuleError};
