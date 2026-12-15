use serde::{Deserialize, Serialize};
use serde_json::Value;
use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MarketSnapshot {
    pub asset: String,
    pub currency: String,
    pub price: f64,
    pub change_24h: Option<f64>,
    pub market_cap: Option<f64>,
    pub volume_24h: Option<f64>,
    #[serde(default)]
    pub liquidity_usd: Option<f64>,
    #[serde(default)]
    pub top10_holder_pct: Option<f64>,
    #[serde(default)]
    pub pool_age_days: Option<f64>,
    #[serde(default)]
    pub gt_score: Option<f64>,
    #[serde(default)]
    pub mint_authority: Option<String>,
    #[serde(default)]
    pub freeze_authority: Option<String>,
    #[serde(default)]
    pub buys_24h: Option<u64>,
    #[serde(default)]
    pub sells_24h: Option<u64>,
    pub updated_at: Option<u64>,
}

impl MarketSnapshot {
    pub fn to_value(&self) -> Value {
        serde_json::to_value(self).unwrap_or(Value::Null)
    }

    pub fn from_token_facts(facts: TokenFacts, now_unix: u64) -> Result<Self, SnapshotError> {
        let price = facts.price_usd.ok_or_else(|| SnapshotError::MissingPrice {
            asset: facts.address.clone(),
            currency: "usd".to_owned(),
        })?;

        Ok(Self {
            asset: facts.address,
            currency: "usd".to_owned(),
            price,
            change_24h: facts.change_24h,
            market_cap: None,
            volume_24h: facts.volume_24h,
            liquidity_usd: facts.liquidity_usd,
            top10_holder_pct: facts.top10_holder_pct,
            pool_age_days: facts.pool_age_days,
            gt_score: facts.gt_score,
            mint_authority: facts.mint_authority,
            freeze_authority: facts.freeze_authority,
            buys_24h: facts.buys_24h,
            sells_24h: facts.sells_24h,
            updated_at: Some(now_unix),
        })
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct TokenQuote {
    pub price_usd: Option<f64>,
    pub change_24h: Option<f64>,
}

pub fn parse_token_quote(address: &str, price: &Value) -> TokenQuote {
    let attributes = price.pointer("/data/attributes");
    TokenQuote {
        price_usd: attributes
            .and_then(|attributes| attributes.get("token_prices"))
            .and_then(|prices| prices.get(address))
            .and_then(number_from_value),
        change_24h: attributes
            .and_then(|attributes| attributes.get("h24_price_change_percentage"))
            .and_then(|changes| changes.get(address))
            .and_then(number_from_value),
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct TokenFacts {
    pub address: String,
    pub name: Option<String>,
    pub symbol: Option<String>,
    pub image_url: Option<String>,
    pub price_usd: Option<f64>,
    pub change_24h: Option<f64>,
    pub liquidity_usd: Option<f64>,
    pub pool_age_days: Option<f64>,
    pub volume_24h: Option<f64>,
    pub gt_score: Option<f64>,
    pub is_honeypot: Option<String>,
    pub developer_holding_pct: Option<f64>,
    pub mint_authority: Option<String>,
    pub freeze_authority: Option<String>,
    pub security_checked: bool,
    pub holders: Option<u64>,
    pub top10_holder_pct: Option<f64>,
    pub buys_24h: Option<u64>,
    pub sells_24h: Option<u64>,
    pub observed_at: u64,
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

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Subject {
    Coin(String),
    SolanaToken(String),
}

const BASE58_ALPHABET: &str = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

pub fn normalize_token_address(raw: &str) -> Result<String, IdentifierError> {
    let value = raw.trim();

    if !(32..=44).contains(&value.len())
        || !value
            .chars()
            .all(|character| BASE58_ALPHABET.contains(character))
    {
        return Err(IdentifierError {
            kind: "token address",
            value: value.to_owned(),
            reason: "expected a base58 Solana mint of 32-44 characters",
        });
    }

    Ok(value.to_owned())
}

pub fn normalize_subject(raw: &str) -> Result<Subject, IdentifierError> {
    let value = raw.trim();

    if let Ok(address) = normalize_token_address(value) {
        return Ok(Subject::SolanaToken(address));
    }

    normalize_asset(value).map(Subject::Coin)
}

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
        liquidity_usd: None,
        top10_holder_pct: None,
        pool_age_days: None,
        gt_score: None,
        mint_authority: None,
        freeze_authority: None,
        buys_24h: None,
        sells_24h: None,
        updated_at,
    })
}

pub fn parse_token_facts(
    address: &str,
    info: &Value,
    pools: &Value,
    price: &Value,
    top_holders: Option<&Value>,
    now_unix: u64,
) -> Result<TokenFacts, SnapshotError> {
    let address = normalize_token_address(address)?;
    let attributes = info
        .pointer("/data/attributes")
        .and_then(Value::as_object)
        .ok_or_else(|| SnapshotError::UnknownAsset(address.clone()))?;

    let name = attributes
        .get("name")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let symbol = attributes
        .get("symbol")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let image_url = attributes
        .get("image_url")
        .or_else(|| attributes.get("image"))
        .and_then(Value::as_str)
        .map(str::to_owned);
    let gt_score = attributes.get("gt_score").and_then(number_from_value);
    let is_honeypot = attributes
        .get("is_honeypot")
        .and_then(Value::as_str)
        .map(str::to_owned);
    let developer_holding_pct = attributes
        .get("developer_holding_percentage")
        .and_then(number_from_value);
    let mint_authority = authority(attributes.get("mint_authority"));
    let freeze_authority = authority(attributes.get("freeze_authority"));
    let security_checked =
        attributes.contains_key("mint_authority") && attributes.contains_key("freeze_authority");
    let holders = attributes
        .get("holders")
        .and_then(|holders| holders.get("count"))
        .and_then(Value::as_u64);
    let top10_holder_pct = top10_excluding_lp(top_holders);

    let pool_items = pools.get("data").and_then(Value::as_array);
    let mut has_pools = false;
    let mut liquidity = 0.0;
    let mut volume = 0.0;
    let mut buys = 0u64;
    let mut sells = 0u64;
    let mut oldest_created: Option<u64> = None;

    for pool in pool_items.into_iter().flatten() {
        let Some(pool_attributes) = pool.get("attributes").and_then(Value::as_object) else {
            continue;
        };
        has_pools = true;

        if let Some(value) = pool_attributes
            .get("reserve_in_usd")
            .and_then(number_from_value)
        {
            liquidity += value;
        }
        if let Some(value) = pool_attributes
            .get("volume_usd")
            .and_then(|volume| volume.get("h24"))
            .and_then(number_from_value)
        {
            volume += value;
        }
        if let Some(value) = pool_attributes
            .get("transactions")
            .and_then(|transactions| transactions.get("h24"))
            .and_then(|h24| h24.get("buys"))
            .and_then(Value::as_u64)
        {
            buys = buys.saturating_add(value);
        }
        if let Some(value) = pool_attributes
            .get("transactions")
            .and_then(|transactions| transactions.get("h24"))
            .and_then(|h24| h24.get("sells"))
            .and_then(Value::as_u64)
        {
            sells = sells.saturating_add(value);
        }
        if let Some(created) = pool_attributes
            .get("pool_created_at")
            .and_then(Value::as_str)
            .and_then(parse_iso8601)
        {
            oldest_created = Some(oldest_created.map_or(created, |oldest| oldest.min(created)));
        }
    }

    let quote = parse_token_quote(&address, price);
    let price_usd = quote.price_usd;
    let change_24h = quote.change_24h;

    Ok(TokenFacts {
        address,
        name,
        symbol,
        image_url,
        price_usd,
        change_24h,
        liquidity_usd: if has_pools {
            Some(liquidity)
        } else {
            Some(0.0)
        },
        pool_age_days: oldest_created
            .map(|created| now_unix.saturating_sub(created) as f64 / 86_400.0),
        volume_24h: if has_pools { Some(volume) } else { None },
        gt_score,
        is_honeypot,
        developer_holding_pct,
        mint_authority,
        freeze_authority,
        security_checked,
        holders,
        top10_holder_pct,
        buys_24h: if has_pools { Some(buys) } else { None },
        sells_24h: if has_pools { Some(sells) } else { None },
        observed_at: now_unix,
    })
}

pub(crate) fn number_from_value(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_str().and_then(|text| text.trim().parse().ok()))
}

fn top10_excluding_lp(top_holders: Option<&Value>) -> Option<f64> {
    let entries = top_holders?
        .pointer("/data/attributes/holders")?
        .as_array()?;

    let mut total = 0.0;
    let mut counted = 0usize;
    for entry in entries {
        if counted == 10 {
            break;
        }
        let label = entry.get("label").and_then(Value::as_str);
        if is_lp_label(label) {
            continue;
        }
        let Some(percentage) = entry.get("percentage").and_then(number_from_value) else {
            continue;
        };
        total += percentage;
        counted += 1;
    }

    (counted > 0).then_some(total)
}

fn is_lp_label(label: Option<&str>) -> bool {
    label.is_some_and(|label| {
        let normalized = label.trim().to_ascii_uppercase();
        normalized == "LP" || normalized.starts_with("LP ") || normalized.contains("LIQUIDITY POOL")
    })
}

fn authority(value: Option<&Value>) -> Option<String> {
    value
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| {
            !value.is_empty()
                && !value.eq_ignore_ascii_case("no")
                && !value.eq_ignore_ascii_case("null")
        })
        .map(str::to_owned)
}

pub fn parse_iso8601(raw: &str) -> Option<u64> {
    let value = raw.trim();
    let bytes = value.as_bytes();
    if bytes.len() < 19 || bytes[4] != b'-' || bytes[7] != b'-' || bytes[10] != b'T' {
        return None;
    }
    let year: i64 = value.get(0..4)?.parse().ok()?;
    let month: i64 = value.get(5..7)?.parse().ok()?;
    let day: i64 = value.get(8..10)?.parse().ok()?;
    let hour: i64 = value.get(11..13)?.parse().ok()?;
    let minute: i64 = value.get(14..16)?.parse().ok()?;
    let second: i64 = value.get(17..19)?.parse().ok()?;
    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || hour > 23
        || minute > 59
        || second > 60
    {
        return None;
    }
    let days = days_from_civil(year, month, day);
    Some((days * 86_400 + hour * 3_600 + minute * 60 + second) as u64)
}

fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = if year >= 0 { year } else { year - 399 } / 400;
    let year_of_era = year - era * 400;
    let month_prime = (month + 9) % 12;
    let day_of_year = (153 * month_prime + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const BONK: &str = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

    #[test]
    fn parses_a_simple_price_payload() {
        let body = json!({
            "bitcoin": { "usd": 145.5, "usd_24h_change": -6.2, "usd_market_cap": 2.8e12, "usd_24h_vol": 4.1e10 },
            "last_updated_at": 1_760_000_000u64
        });
        let snapshot = parse_simple_price(" Bitcoin ", "USD", &body).unwrap();
        assert_eq!(snapshot.asset, "bitcoin");
        assert_eq!(snapshot.price, 145.5);
        assert_eq!(snapshot.updated_at, Some(1_760_000_000));
    }

    #[test]
    fn optional_fields_become_null_ready() {
        let body = json!({ "ethereum": { "idr": 4_500_000 } });
        let snapshot = parse_simple_price("ethereum", "idr", &body).unwrap();
        assert_eq!(snapshot.change_24h, None);
        assert_eq!(snapshot.liquidity_usd, None);
        assert!(snapshot.to_value()["liquidity_usd"].is_null());
    }

    #[test]
    fn validates_identifiers() {
        assert_eq!(normalize_asset("  Avalanche-2 ").unwrap(), "avalanche-2");
        assert!(normalize_asset("bad_asset").is_err());
        assert_eq!(normalize_currency(" IDR ").unwrap(), "idr");
        assert_eq!(normalize_token_address(BONK).unwrap(), BONK);
        assert!(normalize_token_address("bad0address").is_err());
        assert_eq!(
            normalize_subject(" BonK ").unwrap(),
            Subject::Coin("bonk".to_owned())
        );
        assert_eq!(
            normalize_subject(BONK).unwrap(),
            Subject::SolanaToken(BONK.to_owned())
        );
    }

    #[test]
    fn parses_iso8601_pool_timestamps() {
        assert_eq!(parse_iso8601("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_iso8601("2026-05-01T00:00:04Z"), Some(1_777_593_604));
        assert_eq!(parse_iso8601("not-a-date"), None);
    }

    fn info_fixture() -> Value {
        json!({ "data": { "attributes": {
            "address": BONK, "name": "Bonk", "symbol": "Bonk",
            "image_url": "https://example.test/bonk.jpg", "gt_score": 59.32028571428572,
            "mint_authority": "no", "freeze_authority": "no", "is_honeypot": "unknown",
            "developer_holding_percentage": "2.5",
            "holders": { "count": 1_015_290, "distribution_percentage": { "top_10": "40.3643" } }
        } } })
    }

    fn pools_fixture() -> Value {
        json!({ "data": [{ "attributes": {
            "reserve_in_usd": "183021.555", "pool_created_at": "2026-05-01T00:00:04Z",
            "volume_usd": { "h24": "58717.5945757468" },
            "transactions": { "h24": { "buys": 2062, "sells": 2564 } }
        } }] })
    }

    fn price_fixture() -> Value {
        json!({ "data": { "attributes": {
            "token_prices": { "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263": "0.000001899165445" },
            "h24_price_change_percentage": { "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263": "0.696440694" }
        } } })
    }

    fn top_holders_fixture() -> Value {
        json!({ "data": { "attributes": { "holders": [
            { "rank": 1, "address": "h1", "label": null, "percentage": "18.0" },
            { "rank": 2, "address": "h2", "label": "LP", "percentage": "10.0" },
            { "rank": 3, "address": "h3", "label": "Wallet 3", "percentage": "7.5" },
            { "rank": 4, "address": "h4", "label": null, "percentage": "4.5" }
        ] } } })
    }

    fn parsed_facts() -> TokenFacts {
        parse_token_facts(
            BONK,
            &info_fixture(),
            &pools_fixture(),
            &price_fixture(),
            Some(&top_holders_fixture()),
            1_777_766_404,
        )
        .unwrap()
    }

    #[test]
    fn parses_token_facts_from_info_pools_and_price() {
        let facts = parsed_facts();
        assert_eq!(facts.address, BONK);
        assert_eq!(facts.name.as_deref(), Some("Bonk"));
        assert_eq!(facts.price_usd, Some(0.000001899165445));
        assert_eq!(facts.liquidity_usd, Some(183021.555));
        assert_eq!(facts.pool_age_days, Some(2.0));
        assert_eq!(facts.top10_holder_pct, Some(30.0));
        assert_eq!(facts.developer_holding_pct, Some(2.5));
        assert!(facts.security_checked);
        assert_eq!(facts.buys_24h, Some(2062));
        assert_eq!(facts.sells_24h, Some(2564));
    }

    #[test]
    fn omits_top10_concentration_when_lp_excluded_holders_are_unavailable() {
        let missing = parse_token_facts(
            BONK,
            &info_fixture(),
            &pools_fixture(),
            &price_fixture(),
            None,
            1_777_766_404,
        )
        .unwrap();
        let empty = parse_token_facts(
            BONK,
            &info_fixture(),
            &pools_fixture(),
            &price_fixture(),
            Some(&json!({ "data": { "attributes": { "holders": [] } } })),
            1_777_766_404,
        )
        .unwrap();

        assert_eq!(missing.top10_holder_pct, None);
        assert_eq!(empty.top10_holder_pct, None);
    }

    #[test]
    fn builds_a_market_snapshot_from_token_facts() {
        let facts = parsed_facts();
        let snapshot = MarketSnapshot::from_token_facts(facts.clone(), facts.observed_at).unwrap();
        assert_eq!(snapshot.asset, BONK);
        assert_eq!(snapshot.currency, "usd");
        assert_eq!(snapshot.liquidity_usd, Some(183021.555));
        let rule = json!({ "<": [{ "var": "liquidity_usd" }, 250_000] });
        assert_eq!(
            crate::rules::evaluate(&rule, &snapshot.to_value()),
            Ok(true)
        );
    }
}
