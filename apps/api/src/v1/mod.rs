pub mod alerts;
pub mod auth;
pub mod brief;
pub mod consumer;
pub mod cors;
pub mod db;
pub mod error;
pub mod evaluate;
pub mod explorer;
pub mod health;
pub mod history;
pub mod insights;
pub mod internal;
pub mod monitors;
pub mod recommend;
pub mod scan;

pub use brief::chart_brief;
pub use cors::{apply_cors, preflight};
pub use evaluate::{evaluate_price, evaluate_rule};
pub use explorer::{explorer_search, explorer_trending};
pub use health::health;
pub use history::{demo_history, history};
pub use insights::{demo_insights, insights};
pub use monitors::{create_monitor, delete_monitor, get_monitor};
pub use recommend::recommendations;
pub use scan::scan;

pub const DEMO_ADDRESSES: [&str; 3] = [
    "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump",
    "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
];

pub fn is_demo_address(address: &str) -> bool {
    DEMO_ADDRESSES.contains(&address)
}
