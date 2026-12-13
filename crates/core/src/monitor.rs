use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

use crate::market::{
    normalize_currency, normalize_subject, IdentifierError, MarketSnapshot, Subject,
};
use crate::rules::{validate, RuleError};

pub const DEFAULT_INTERVAL_SECS: u64 = 300;
pub const MIN_INTERVAL_SECS: u64 = 60;
pub const MAX_INTERVAL_SECS: u64 = 86_400;

/// Client-supplied monitor definition. The server owns the id.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct MonitorSpec {
    pub asset: String,
    pub currency: String,
    pub rule: Value,
    #[serde(default = "default_interval")]
    pub interval_secs: u64,
    #[serde(default)]
    pub max_checks: Option<u32>,
    #[serde(default)]
    pub webhook_url: Option<String>,
    #[serde(default)]
    pub expires_at: Option<u64>,
}

fn default_interval() -> u64 {
    DEFAULT_INTERVAL_SECS
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MonitorConfig {
    pub id: String,
    pub asset: String,
    pub currency: String,
    pub rule: Value,
    pub interval_secs: u64,
    pub max_checks: Option<u32>,
    pub webhook_url: Option<String>,
    pub expires_at: Option<u64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MonitorStatus {
    Running,
    Completed,
    Stopped,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LastCheck {
    pub checked_at: u64,
    pub snapshot: MarketSnapshot,
    pub matched: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MonitorState {
    pub config: MonitorConfig,
    pub status: MonitorStatus,
    pub checks: u32,
    pub triggers: u32,
    pub last_check: Option<LastCheck>,
    pub last_error: Option<String>,
    pub next_check_at: Option<u64>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum MonitorError {
    #[error(transparent)]
    Identifier(#[from] IdentifierError),
    #[error("monitor id must not be empty")]
    InvalidId,
    #[error("interval_secs must be between {min} and {max}, got {actual}")]
    IntervalOutOfRange { min: u64, max: u64, actual: u64 },
    #[error("max_checks must be greater than zero")]
    MaxChecksZero,
    #[error("webhook_url must start with http:// or https:// and be at most 2048 characters")]
    InvalidWebhook,
    #[error(transparent)]
    Rule(#[from] RuleError),
}

impl MonitorSpec {
    pub fn validate(&self) -> Result<(), MonitorError> {
        validate_fields(
            &self.asset,
            &self.currency,
            self.interval_secs,
            self.max_checks,
            self.webhook_url.as_deref(),
            &self.rule,
        )
    }

    /// Validates, normalizes identifiers, and attaches a server-generated id.
    pub fn into_config(self, id: impl Into<String>) -> Result<MonitorConfig, MonitorError> {
        self.validate()?;

        let asset = match normalize_subject(&self.asset)? {
            Subject::Coin(id) => id,
            Subject::SolanaToken(address) => address,
        };
        let currency = normalize_currency(&self.currency)?;
        let webhook_url = self.webhook_url.map(|url| url.trim().to_owned());

        Ok(MonitorConfig {
            id: id.into(),
            asset,
            currency,
            rule: self.rule,
            interval_secs: self.interval_secs,
            max_checks: self.max_checks,
            webhook_url,
            expires_at: self.expires_at,
        })
    }
}

impl MonitorConfig {
    pub fn validate(&self) -> Result<(), MonitorError> {
        if self.id.trim().is_empty() {
            return Err(MonitorError::InvalidId);
        }

        validate_fields(
            &self.asset,
            &self.currency,
            self.interval_secs,
            self.max_checks,
            self.webhook_url.as_deref(),
            &self.rule,
        )
    }
}

impl MonitorState {
    pub fn new(config: MonitorConfig, now_ms: u64) -> Self {
        Self {
            next_check_at: Some(now_ms.saturating_add(config.interval_secs.saturating_mul(1_000))),
            config,
            status: MonitorStatus::Running,
            checks: 0,
            triggers: 0,
            last_check: None,
            last_error: None,
        }
    }
}

fn validate_fields(
    asset: &str,
    currency: &str,
    interval_secs: u64,
    max_checks: Option<u32>,
    webhook_url: Option<&str>,
    rule: &Value,
) -> Result<(), MonitorError> {
    normalize_subject(asset)?;
    normalize_currency(currency)?;

    if !(MIN_INTERVAL_SECS..=MAX_INTERVAL_SECS).contains(&interval_secs) {
        return Err(MonitorError::IntervalOutOfRange {
            min: MIN_INTERVAL_SECS,
            max: MAX_INTERVAL_SECS,
            actual: interval_secs,
        });
    }

    if max_checks == Some(0) {
        return Err(MonitorError::MaxChecksZero);
    }

    if let Some(url) = webhook_url {
        let url = url.trim();
        if url.len() > 2048 || !(url.starts_with("http://") || url.starts_with("https://")) {
            return Err(MonitorError::InvalidWebhook);
        }
    }

    validate(rule)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn valid_spec() -> MonitorSpec {
        MonitorSpec {
            asset: " Bitcoin ".to_owned(),
            currency: "USD".to_owned(),
            rule: json!({ "<": [{ "var": "price" }, 150] }),
            interval_secs: 300,
            max_checks: None,
            webhook_url: None,
            expires_at: None,
        }
    }

    #[test]
    fn applies_defaults_and_normalizes_config() {
        let spec: MonitorSpec = serde_json::from_value(json!({
            "asset": "Bitcoin",
            "currency": "usd",
            "rule": { "<": [{ "var": "price" }, 150] }
        }))
        .unwrap();
        assert_eq!(spec.interval_secs, DEFAULT_INTERVAL_SECS);

        let config = valid_spec().into_config("monitor-1").unwrap();
        assert_eq!(config.id, "monitor-1");
        assert_eq!(config.asset, "bitcoin");
        assert_eq!(config.currency, "usd");
        assert_eq!(config.interval_secs, 300);
    }

    #[test]
    fn rejects_invalid_interval_and_limits() {
        let mut spec = valid_spec();
        spec.interval_secs = MIN_INTERVAL_SECS - 1;
        assert!(matches!(
            spec.into_config("m1"),
            Err(MonitorError::IntervalOutOfRange { .. })
        ));

        let mut spec = valid_spec();
        spec.interval_secs = MAX_INTERVAL_SECS + 1;
        assert!(matches!(
            spec.into_config("m1"),
            Err(MonitorError::IntervalOutOfRange { .. })
        ));

        let mut spec = valid_spec();
        spec.max_checks = Some(0);
        assert_eq!(spec.into_config("m1"), Err(MonitorError::MaxChecksZero));
    }

    #[test]
    fn rejects_bad_rules_and_webhooks() {
        let mut spec = valid_spec();
        spec.rule = json!({ "nope": [] });
        assert!(matches!(
            spec.into_config("m1"),
            Err(MonitorError::Rule(RuleError::UnsupportedOperator(operator))) if operator == "nope"
        ));

        let mut spec = valid_spec();
        spec.webhook_url = Some("ftp://example.com/hook".to_owned());
        assert_eq!(spec.into_config("m1"), Err(MonitorError::InvalidWebhook));

        let mut spec = valid_spec();
        spec.webhook_url = Some(format!("https://example.com/{}", "a".repeat(2048)));
        assert_eq!(spec.into_config("m1"), Err(MonitorError::InvalidWebhook));
    }

    #[test]
    fn rejects_unknown_fields_and_bad_identifiers() {
        assert!(serde_json::from_value::<MonitorSpec>(json!({
            "asset": "bitcoin",
            "currency": "usd",
            "rule": true,
            "unexpected": 1
        }))
        .is_err());

        let mut spec = valid_spec();
        spec.asset = "bad_asset".to_owned();
        assert!(matches!(
            spec.into_config("m1"),
            Err(MonitorError::Identifier(IdentifierError {
                kind: "asset",
                ..
            }))
        ));

        let mut spec = valid_spec();
        spec.currency = "u".to_owned();
        assert!(matches!(
            spec.into_config("m1"),
            Err(MonitorError::Identifier(IdentifierError {
                kind: "currency",
                ..
            }))
        ));
    }

    #[test]
    fn config_validation_requires_an_id() {
        let mut config = valid_spec().into_config("m1").unwrap();
        assert_eq!(config.validate(), Ok(()));

        config.id.clear();
        assert_eq!(config.validate(), Err(MonitorError::InvalidId));
    }

    #[test]
    fn state_starts_running_with_a_future_check() {
        let config = valid_spec().into_config("m1").unwrap();
        let state = MonitorState::new(config, 1_000);

        assert_eq!(state.status, MonitorStatus::Running);
        assert_eq!(state.checks, 0);
        assert_eq!(state.triggers, 0);
        assert_eq!(state.next_check_at, Some(301_000));
    }
}
