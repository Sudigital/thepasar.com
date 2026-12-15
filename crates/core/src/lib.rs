//! Pure domain logic shared by the Worker and its tests.
//!
//! The crate deliberately has no Cloudflare or network dependencies so it can be
//! compiled and tested on the host as well as to `wasm32-unknown-unknown`.

pub mod explorer;
pub mod history;
pub mod insights;
pub mod market;
pub mod monitor;
pub mod rules;
pub mod safety;
pub mod strategy;

pub use explorer::{
    parse_explorer, ExplorerBoard, ExplorerFeed, ExplorerPool, ExplorerToken, MAX_EXPLORER_POOLS,
    MAX_EXPLORER_TOKENS,
};
pub use history::{
    parse_ohlcv, parse_token_meta, HistoryError, HistoryPoint, TokenHistory, TokenMeta,
};
pub use insights::{
    parse_global, parse_holders, parse_market, parse_movers, parse_news, parse_off_hours,
    parse_pools, parse_rwa_asset, parse_token, parse_traders, parse_trades, parse_trending,
    rwa_candidate_ids, InsightDistribution, InsightGlobal, InsightHolder, InsightHolders,
    InsightIssuer, InsightMarket, InsightMarketContext, InsightMover, InsightNews, InsightOffHours,
    InsightOffHoursMove, InsightPool, InsightPoolWindow, InsightReceipt, InsightRwa,
    InsightRwaMarket, InsightRwaMarketData, InsightRwaToken, InsightToken, InsightTrade,
    InsightTrader, InsightTrending, TokenInsight,
};
pub use market::{
    normalize_asset, normalize_currency, normalize_subject, normalize_token_address, parse_iso8601,
    parse_simple_price, parse_token_facts, parse_token_quote, IdentifierError, MarketSnapshot,
    SnapshotError, Subject, TokenFacts, TokenQuote,
};
pub use monitor::{
    MonitorConfig, MonitorError, MonitorSpec, MonitorState, MonitorStatus, DEFAULT_INTERVAL_SECS,
    MAX_INTERVAL_SECS, MIN_INTERVAL_SECS,
};
pub use rules::{evaluate, validate, RuleError};
pub use safety::{
    check, MarginBand, MarginBoundary, SafetyCheck, SafetyMargin, SafetyThresholds, SafetyVerdict,
};
pub use strategy::{
    evaluate_latest, StrategyConfig, StrategyContext, StrategyError, StrategyEvaluation,
};
