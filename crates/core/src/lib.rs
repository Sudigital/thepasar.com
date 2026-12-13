//! Pure domain logic shared by the Worker and its tests.
//!
//! The crate deliberately has no Cloudflare or network dependencies so it can be
//! compiled and tested on the host as well as to `wasm32-unknown-unknown`.

pub mod history;
pub mod market;
pub mod monitor;
pub mod rules;
pub mod safety;
pub mod strategy;

pub use history::{
    parse_ohlcv, parse_token_meta, HistoryError, HistoryPoint, TokenHistory, TokenMeta,
};
pub use market::{
    normalize_asset, normalize_currency, normalize_subject, normalize_token_address,
    parse_simple_price, parse_token_facts, IdentifierError, MarketSnapshot, SnapshotError, Subject,
    TokenFacts,
};
pub use monitor::{
    MonitorConfig, MonitorError, MonitorSpec, MonitorState, MonitorStatus, DEFAULT_INTERVAL_SECS,
    MAX_INTERVAL_SECS, MIN_INTERVAL_SECS,
};
pub use rules::{evaluate, validate, RuleError};
pub use safety::{check, SafetyCheck, SafetyVerdict};
pub use strategy::{evaluate_latest, StrategyConfig, StrategyError, StrategyEvaluation};
