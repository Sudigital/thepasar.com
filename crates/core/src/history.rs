use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct HistoryPoint {
    pub time: u64,
    pub close: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub open: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub high: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub low: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub volume: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TokenHistory {
    pub address: String,
    pub pool: String,
    pub points: Vec<HistoryPoint>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reserve_usd: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pool_age_hours: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recent_buy_ratio: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub symbol: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub price_usd: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub change_24h: Option<f64>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TokenMeta {
    pub name: Option<String>,
    pub symbol: Option<String>,
    pub image: Option<String>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum HistoryError {
    #[error("history response has no ohlcv_list")]
    MissingList,
    #[error("history response has no usable points")]
    Empty,
}

/// Parse a CoinGecko onchain OHLCV payload into ascending close prices.
///
/// CoinGecko returns `ohlcv_list` newest first, with rows shaped
/// `[timestamp, open, high, low, close, volume]`.
pub fn parse_ohlcv(address: &str, pool: &str, body: &Value) -> Result<TokenHistory, HistoryError> {
    let list = body
        .pointer("/data/attributes/ohlcv_list")
        .and_then(Value::as_array)
        .ok_or(HistoryError::MissingList)?;

    let mut points: Vec<HistoryPoint> = list
        .iter()
        .filter_map(|entry| {
            let entry = entry.as_array()?;
            let time = entry.first()?.as_u64()?;
            let close = entry.get(4)?.as_f64()?;
            if !close.is_finite() || close <= 0.0 {
                return None;
            }
            let open = entry.get(1).and_then(Value::as_f64);
            let high = entry.get(2).and_then(Value::as_f64);
            let low = entry.get(3).and_then(Value::as_f64);
            let volume = entry.get(5).and_then(Value::as_f64);
            Some(HistoryPoint {
                time,
                close,
                open,
                high,
                low,
                volume,
            })
        })
        .collect();

    points.sort_by_key(|point| point.time);
    points.dedup_by_key(|point| point.time);

    if points.is_empty() {
        return Err(HistoryError::Empty);
    }

    Ok(TokenHistory {
        address: address.to_owned(),
        pool: pool.to_owned(),
        points,
        reserve_usd: None,
        pool_age_hours: None,
        recent_buy_ratio: None,
        name: None,
        symbol: None,
        image: None,
        price_usd: None,
        change_24h: None,
    })
}

/// Parse the display name and symbol from a CoinGecko contract payload.
pub fn parse_token_meta(body: &Value) -> TokenMeta {
    let root = body.pointer("/data/attributes").unwrap_or(body);
    let text = |key: &str| {
        root.get(key)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(|value| value.chars().take(48).collect())
    };

    let image = root
        .get("image_url")
        .or_else(|| root.get("image"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.chars().take(512).collect());

    TokenMeta {
        name: text("name"),
        symbol: text("symbol"),
        image,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_newest_first_into_ascending_closes() {
        let body = json!({
            "data": { "attributes": { "ohlcv_list": [
                [300, 1.0, 1.1, 0.9, 1.05, 10.0],
                [100, 1.0, 1.2, 0.8, 1.0, 5.0],
                [200, 1.0, 1.1, 0.7, 0.95, 7.0]
            ] } }
        });

        let history = parse_ohlcv("mint", "pool", &body).expect("history");
        assert_eq!(history.pool, "pool");
        assert_eq!(
            history
                .points
                .iter()
                .map(|point| (point.time, point.close))
                .collect::<Vec<_>>(),
            vec![(100, 1.0), (200, 0.95), (300, 1.05)]
        );
    }

    #[test]
    fn skips_malformed_and_non_positive_rows() {
        let body = json!({
            "data": { "attributes": { "ohlcv_list": [
                [100, 1.0, 1.0, 1.0, 0.0, 1.0],
                ["bad"],
                [200, 1.0, 1.0, 1.0, 2.0, 1.0]
            ] } }
        });

        let history = parse_ohlcv("mint", "pool", &body).expect("history");
        assert_eq!(history.points.len(), 1);
        assert_eq!(history.points[0].close, 2.0);
    }

    #[test]
    fn rejects_missing_or_empty_lists() {
        assert_eq!(
            parse_ohlcv("mint", "pool", &json!({ "data": {} })),
            Err(HistoryError::MissingList)
        );
        assert_eq!(
            parse_ohlcv(
                "mint",
                "pool",
                &json!({ "data": { "attributes": { "ohlcv_list": [] } } })
            ),
            Err(HistoryError::Empty)
        );
    }

    #[test]
    fn parses_trimmed_meta_and_ignores_empty_fields() {
        let meta = parse_token_meta(&json!({
            "name": "  Pudgy Penguins  ",
            "symbol": "PENGU"
        }));
        assert_eq!(meta.name.as_deref(), Some("Pudgy Penguins"));
        assert_eq!(meta.symbol.as_deref(), Some("PENGU"));

        let empty = parse_token_meta(&json!({ "name": "   ", "symbol": null }));
        assert_eq!(empty, TokenMeta::default());

        let nested = parse_token_meta(&json!({
            "data": { "attributes": { "name": "Bonk", "symbol": "Bonk" } }
        }));
        assert_eq!(nested.name.as_deref(), Some("Bonk"));
        assert_eq!(nested.symbol.as_deref(), Some("Bonk"));
    }
}
