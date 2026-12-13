use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

/// Normalized CoinGecko `/simple/price` payload used by the rules engine.
///
/// Optional fields serialize as `null`, so `{"var": "change_24h"}` resolves to
/// `null` rather than an evaluation error when CoinGecko omits it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MarketSnapshot {
    pub asset: String,
    pub currency: String,
    pub price: f64,
    pub change_24h: Option<f64>,
    pub market_cap: Option<f64>,
    pub volume_24h: Option<f64>,
    pub updated_at: Option<u64>,
}

impl MarketSnapshot {
    pub fn to_value(&self) -> Value {
        serde_json::to_value(self).unwrap_or(Value::Null)
    }
}

#[derive(Debug, Error, PartialEq, Eq)]
#[error("invalid {kind} `{value}`: {reason}")]
pub struct IdentifierError {
    pub kind: &'static str,
    pub value: String,
    pub reason: &'static str,
}

#[derive(Debug, Error, PartialEq)]
pub enum SnapshotError {
    #[error(transparent)]
    Identifier(#[from] IdentifierError),
    #[error("CoinGecko response must be a JSON object")]
    InvalidResponse,
    #[error("CoinGecko response did not include asset `{0}`")]
    UnknownAsset(String),
    #[error("CoinGecko response did not include a `{currency}` price for `{asset}`")]
    MissingPrice { asset: String, currency: String },
}

/// Lowercases and validates a CoinGecko asset id (e.g. `bitcoin`, `avalanche-2`).
pub fn normalize_asset(raw: &str) -> Result<String, IdentifierError> {
    let value = raw.trim().to_ascii_lowercase();

    if value.is_empty() {
        return Err(IdentifierError {
            kind: "asset",
            value,
            reason: "must not be empty",
        });
    }
    if value.len() > 64 {
        return Err(IdentifierError {
            kind: "asset",
            value,
            reason: "must be at most 64 characters",
        });
    }
    if value.starts_with('-') || value.ends_with('-') {
        return Err(IdentifierError {
            kind: "asset",
            value,
            reason: "must not start or end with a hyphen",
        });
    }
    if !value.chars().all(|character| {
        character.is_ascii_lowercase() || character.is_ascii_digit() || character == '-'
    }) {
        return Err(IdentifierError {
            kind: "asset",
            value,
            reason: "expected lowercase letters, digits, or hyphens",
        });
    }

    Ok(value)
}

/// Lowercases and validates a quote currency (e.g. `usd`, `idr`, `btc`).
pub fn normalize_currency(raw: &str) -> Result<String, IdentifierError> {
    let value = raw.trim().to_ascii_lowercase();

    if !(2..=12).contains(&value.len()) {
        return Err(IdentifierError {
            kind: "currency",
            value,
            reason: "must be between 2 and 12 characters",
        });
    }
    if !value
        .chars()
        .all(|character| character.is_ascii_lowercase())
    {
        return Err(IdentifierError {
            kind: "currency",
            value,
            reason: "expected lowercase letters only",
        });
    }

    Ok(value)
}

/// Parses the subset of `/simple/price` we request.
///
/// Expected shape:
/// ```json
/// {
///   "bitcoin": {
///     "usd": 145.0,
///     "usd_24h_change": -6.2,
///     "usd_market_cap": 2800000000000,
///     "usd_24h_vol": 41000000000
///   },
///   "last_updated_at": 1760000000
/// }
/// ```
pub fn parse_simple_price(
    asset: &str,
    currency: &str,
    body: &Value,
) -> Result<MarketSnapshot, SnapshotError> {
    let asset = normalize_asset(asset)?;
    let currency = normalize_currency(currency)?;

    let root = body.as_object().ok_or(SnapshotError::InvalidResponse)?;
    let asset_data = root
        .get(&asset)
        .and_then(Value::as_object)
        .ok_or_else(|| SnapshotError::UnknownAsset(asset.clone()))?;

    let price = asset_data
        .get(&currency)
        .and_then(Value::as_f64)
        .ok_or_else(|| SnapshotError::MissingPrice {
            asset: asset.clone(),
            currency: currency.clone(),
        })?;

    let change_24h = asset_data
        .get(&format!("{currency}_24h_change"))
        .and_then(Value::as_f64);
    let market_cap = asset_data
        .get(&format!("{currency}_market_cap"))
        .and_then(Value::as_f64);
    let volume_24h = asset_data
        .get(&format!("{currency}_24h_vol"))
        .and_then(Value::as_f64);
    let updated_at = root
        .get("last_updated_at")
        .and_then(Value::as_u64)
        .or_else(|| asset_data.get("last_updated_at").and_then(Value::as_u64));

    Ok(MarketSnapshot {
        asset,
        currency,
        price,
        change_24h,
        market_cap,
        volume_24h,
        updated_at,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_a_simple_price_payload() {
        let body = json!({
            "bitcoin": {
                "usd": 145.5,
                "usd_24h_change": -6.2,
                "usd_market_cap": 2.8e12,
                "usd_24h_vol": 4.1e10
            },
            "last_updated_at": 1_760_000_000u64
        });

        let snapshot = parse_simple_price(" Bitcoin ", "USD", &body).unwrap();

        assert_eq!(snapshot.asset, "bitcoin");
        assert_eq!(snapshot.currency, "usd");
        assert_eq!(snapshot.price, 145.5);
        assert_eq!(snapshot.change_24h, Some(-6.2));
        assert_eq!(snapshot.market_cap, Some(2.8e12));
        assert_eq!(snapshot.volume_24h, Some(4.1e10));
        assert_eq!(snapshot.updated_at, Some(1_760_000_000));
    }

    #[test]
    fn optional_fields_become_null_ready() {
        let body = json!({ "ethereum": { "idr": 4_500_000 } });
        let snapshot = parse_simple_price("ethereum", "idr", &body).unwrap();

        assert_eq!(snapshot.price, 4_500_000.0);
        assert_eq!(snapshot.change_24h, None);
        assert_eq!(snapshot.market_cap, None);
        assert_eq!(snapshot.volume_24h, None);
        assert_eq!(snapshot.updated_at, None);
        assert!(snapshot.to_value()["change_24h"].is_null());
    }

    #[test]
    fn reports_missing_assets_and_prices() {
        assert_eq!(
            parse_simple_price("bitcoin", "usd", &json!({ "ethereum": { "usd": 1 } })),
            Err(SnapshotError::UnknownAsset("bitcoin".to_owned()))
        );
        assert_eq!(
            parse_simple_price("bitcoin", "usd", &json!({ "bitcoin": { "idr": 1 } })),
            Err(SnapshotError::MissingPrice {
                asset: "bitcoin".to_owned(),
                currency: "usd".to_owned(),
            })
        );
        assert_eq!(
            parse_simple_price("bitcoin", "usd", &json!([1, 2])),
            Err(SnapshotError::InvalidResponse)
        );
    }

    #[test]
    fn validates_identifiers() {
        assert_eq!(normalize_asset("  Avalanche-2 ").unwrap(), "avalanche-2");
        assert_eq!(normalize_asset("1inch").unwrap(), "1inch");
        assert!(normalize_asset("").is_err());
        assert!(normalize_asset("-bad").is_err());
        assert!(normalize_asset("bad_asset").is_err());
        assert!(normalize_asset(&"a".repeat(65)).is_err());

        assert_eq!(normalize_currency(" IDR ").unwrap(), "idr");
        assert!(normalize_currency("u").is_err());
        assert!(normalize_currency("usd1").is_err());
    }
}
