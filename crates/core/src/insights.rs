use std::collections::{BTreeMap, HashMap};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::market::{number_from_value, parse_iso8601, TokenFacts};
use crate::safety::SafetyCheck;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct TokenInsight {
    pub address: String,
    pub timeframe: String,
    pub window: String,
    pub token: Option<InsightToken>,
    pub market: Option<InsightMarket>,
    pub safety: Option<SafetyCheck>,
    pub holders: Option<InsightHolders>,
    pub pools: Vec<InsightPool>,
    pub traders: Vec<InsightTrader>,
    pub trades: Vec<InsightTrade>,
    pub rwa: Option<InsightRwa>,
    pub news: Vec<InsightNews>,
    pub market_context: Option<InsightMarketContext>,
    pub errors: BTreeMap<String, String>,
    pub receipts: BTreeMap<String, InsightReceipt>,
    pub fetched_at: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InsightReceipt {
    pub endpoint: String,
    pub fetched_at: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightToken {
    pub address: String,
    pub name: Option<String>,
    pub symbol: Option<String>,
    pub image: Option<String>,
    pub description: Option<String>,
    pub categories: Vec<String>,
    pub websites: Vec<String>,
    pub twitter: Option<String>,
    pub telegram: Option<String>,
    pub gt_verified: bool,
    pub coingecko_coin_id: Option<String>,
    pub gt_score_details: BTreeMap<String, f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightMarket {
    pub price_usd: Option<f64>,
    pub change_24h: Option<f64>,
    pub market_cap: Option<f64>,
    pub fdv: Option<f64>,
    pub volume_24h: Option<f64>,
    pub liquidity_usd: Option<f64>,
    pub pool_age_days: Option<f64>,
    pub buys_24h: Option<u64>,
    pub sells_24h: Option<u64>,
    pub high_24h: Option<f64>,
    pub low_24h: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightDistribution {
    pub top_10: Option<f64>,
    pub next_10: Option<f64>,
    pub next_20: Option<f64>,
    pub rest: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightHolder {
    pub rank: Option<u64>,
    pub address: String,
    pub label: Option<String>,
    pub amount: Option<f64>,
    pub percentage: Option<f64>,
    pub value_usd: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightHolders {
    pub count: Option<u64>,
    pub top_10_pct: Option<f64>,
    pub distribution: Option<InsightDistribution>,
    pub top: Vec<InsightHolder>,
    pub updated_at: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightPoolWindow {
    pub volume_usd: Option<f64>,
    pub price_change_pct: Option<f64>,
    pub buys: Option<u64>,
    pub sells: Option<u64>,
    pub unique_traders: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightPool {
    pub address: String,
    pub name: Option<String>,
    pub dex: Option<String>,
    pub reserve_usd: Option<f64>,
    pub price_usd: Option<f64>,
    pub price_change_pct: Option<f64>,
    pub volume_usd: Option<f64>,
    pub buys: Option<u64>,
    pub sells: Option<u64>,
    pub unique_traders: Option<u64>,
    pub pool_created_at: Option<u64>,
    pub windows: BTreeMap<String, InsightPoolWindow>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightTrader {
    pub address: String,
    pub realized_pnl_usd: Option<f64>,
    pub unrealized_pnl_usd: Option<f64>,
    pub token_balance: Option<f64>,
    pub average_buy_price_usd: Option<f64>,
    pub average_sell_price_usd: Option<f64>,
    pub total_buy_count: Option<u64>,
    pub total_sell_count: Option<u64>,
    pub total_buy_usd: Option<f64>,
    pub total_sell_usd: Option<f64>,
    pub explorer_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightTrade {
    pub tx_hash: Option<String>,
    pub timestamp: u64,
    pub kind: Option<String>,
    pub volume_usd: Option<f64>,
    pub price_usd: Option<f64>,
    pub dex: Option<String>,
    pub pool_address: Option<String>,
    pub from_token_address: Option<String>,
    pub to_token_address: Option<String>,
    pub from_amount: Option<f64>,
    pub to_amount: Option<f64>,
    pub tx_from_address: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightNews {
    pub title: String,
    pub url: String,
    pub image: Option<String>,
    pub author: Option<String>,
    pub source: Option<String>,
    pub posted_at: u64,
    pub related_coin_ids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightIssuer {
    pub id: String,
    pub name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightRwaToken {
    pub id: String,
    pub symbol: Option<String>,
    pub name: Option<String>,
    pub issuer: Option<InsightIssuer>,
    pub solana_address: Option<String>,
    pub platforms: BTreeMap<String, String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightRwaMarketData {
    pub price_usd: Option<f64>,
    pub market_cap: Option<f64>,
    pub volume_24h: Option<f64>,
    pub change_24h: Option<f64>,
    pub high_24h: Option<f64>,
    pub low_24h: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightRwaMarket {
    pub market: Option<String>,
    pub market_logo: Option<String>,
    pub base: Option<String>,
    pub target: Option<String>,
    pub price_usd: Option<f64>,
    pub volume_usd: Option<f64>,
    pub trade_url: Option<String>,
    pub coin_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightOffHoursMove {
    pub timestamp: u64,
    pub change_pct: f64,
    pub session: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightRwa {
    pub id: String,
    pub name: String,
    pub symbol: Option<String>,
    pub asset_type: Option<String>,
    pub image: Option<String>,
    pub market: Option<InsightRwaMarketData>,
    pub tokens: Vec<InsightRwaToken>,
    pub markets: Vec<InsightRwaMarket>,
    pub off_hours: Option<InsightOffHours>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightOffHours {
    pub open_hours: u64,
    pub closed_hours: u64,
    pub open_avg_abs_pct: Option<f64>,
    pub closed_avg_abs_pct: Option<f64>,
    pub open_max_abs_pct: Option<f64>,
    pub closed_max_abs_pct: Option<f64>,
    pub largest_closed: Vec<InsightOffHoursMove>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightGlobal {
    pub total_market_cap_usd: Option<f64>,
    pub total_volume_usd: Option<f64>,
    pub market_cap_change_percentage_24h_usd: Option<f64>,
    pub btc_dominance: Option<f64>,
    pub eth_dominance: Option<f64>,
    pub active_cryptocurrencies: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightMover {
    pub id: String,
    pub name: String,
    pub symbol: String,
    pub image: Option<String>,
    pub price_usd: Option<f64>,
    pub change_24h: Option<f64>,
    pub market_cap: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct InsightTrending {
    pub id: String,
    pub name: String,
    pub symbol: String,
    pub image: Option<String>,
    pub market_cap_rank: Option<u64>,
    pub price_usd: Option<f64>,
    pub change_24h: Option<f64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct InsightMarketContext {
    pub global: Option<InsightGlobal>,
    pub gainers: Vec<InsightMover>,
    pub losers: Vec<InsightMover>,
    pub trending: Vec<InsightTrending>,
}

fn text(value: Option<&Value>) -> Option<String> {
    value
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(|value| value.chars().take(200).collect())
}

fn long_text(value: Option<&Value>, limit: usize) -> Option<String> {
    value
        .and_then(Value::as_str)
        .map(|value| value.trim().trim_matches('"'))
        .filter(|value| !value.is_empty())
        .map(|value| value.chars().take(limit).collect())
}

fn integer(value: Option<&Value>) -> Option<u64> {
    value.and_then(Value::as_u64).or_else(|| {
        value
            .and_then(Value::as_f64)
            .filter(|value| *value >= 0.0)
            .map(|value| value as u64)
    })
}

fn text_list(value: Option<&Value>, limit: usize) -> Vec<String> {
    value
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .take(limit)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default()
}

pub fn parse_token(address: &str, body: &Value) -> Option<InsightToken> {
    let attributes = body.pointer("/data/attributes")?.as_object()?;
    Some(InsightToken {
        address: address.to_owned(),
        name: text(attributes.get("name")),
        symbol: text(attributes.get("symbol")),
        image: text(
            attributes
                .get("image_url")
                .or_else(|| attributes.get("image")),
        ),
        description: long_text(attributes.get("description"), 1_400),
        categories: text_list(attributes.get("categories"), 6),
        websites: text_list(attributes.get("websites"), 3),
        twitter: text(attributes.get("twitter_handle")),
        telegram: text(attributes.get("telegram_handle")),
        gt_verified: attributes
            .get("gt_verified")
            .and_then(Value::as_bool)
            .unwrap_or(false),
        coingecko_coin_id: text(attributes.get("coingecko_coin_id")),
        gt_score_details: attributes
            .get("gt_score_details")
            .and_then(Value::as_object)
            .map(|values| {
                values
                    .iter()
                    .filter_map(|(key, value)| Some((key.clone(), number_from_value(value)?)))
                    .collect()
            })
            .unwrap_or_default(),
    })
}

pub fn parse_market(facts: &TokenFacts, coin: Option<&Value>) -> InsightMarket {
    let market_data = coin.and_then(|body| body.get("market_data"));
    let usd = |key: &str| {
        market_data
            .and_then(|data| data.get(key))
            .and_then(|value| value.get("usd"))
            .and_then(number_from_value)
    };

    InsightMarket {
        price_usd: facts.price_usd.or_else(|| usd("current_price")),
        change_24h: facts.change_24h.or_else(|| {
            market_data
                .and_then(|data| data.get("price_change_percentage_24h"))
                .and_then(number_from_value)
        }),
        market_cap: usd("market_cap"),
        fdv: usd("fully_diluted_valuation"),
        volume_24h: usd("total_volume").or(facts.volume_24h),
        liquidity_usd: facts.liquidity_usd,
        pool_age_days: facts.pool_age_days,
        buys_24h: facts.buys_24h,
        sells_24h: facts.sells_24h,
        high_24h: usd("high_24h"),
        low_24h: usd("low_24h"),
    }
}

pub fn parse_holders(info: &Value, top: Option<&Value>) -> InsightHolders {
    let attributes = info.pointer("/data/attributes");
    let holders = attributes.and_then(|value| value.get("holders"));
    let distribution = holders.and_then(|value| value.get("distribution_percentage"));
    let number = |key: &str| {
        distribution
            .and_then(|value| value.get(key))
            .and_then(number_from_value)
    };

    let entries = top
        .and_then(|body| body.pointer("/data/attributes/holders"))
        .and_then(Value::as_array);
    let top_holders = entries
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let address = text(entry.get("address"))?;
            Some(InsightHolder {
                rank: integer(entry.get("rank")),
                address,
                label: text(entry.get("label")),
                amount: entry.get("amount").and_then(number_from_value),
                percentage: entry.get("percentage").and_then(number_from_value),
                value_usd: entry.get("value").and_then(number_from_value),
            })
        })
        .collect();

    InsightHolders {
        count: holders
            .and_then(|value| value.get("count"))
            .and_then(Value::as_u64),
        top_10_pct: number("top_10"),
        distribution: distribution.map(|_| InsightDistribution {
            top_10: number("top_10"),
            next_10: number("11_20"),
            next_20: number("21_40"),
            rest: number("rest"),
        }),
        top: top_holders,
        updated_at: top
            .and_then(|body| body.pointer("/data/attributes/last_updated_at"))
            .and_then(Value::as_str)
            .and_then(parse_iso8601)
            .or_else(|| {
                holders
                    .and_then(|value| value.get("last_updated"))
                    .and_then(Value::as_str)
                    .and_then(parse_iso8601)
            }),
    }
}

pub fn parse_pools(body: &Value, window: &str) -> Vec<InsightPool> {
    let dexes: HashMap<&str, &str> = body
        .get("included")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter(|item| item.get("type").and_then(Value::as_str) == Some("dex"))
        .filter_map(|item| {
            Some((
                item.get("id")?.as_str()?,
                item.pointer("/attributes/name")?.as_str()?,
            ))
        })
        .collect();

    let mut pools: Vec<InsightPool> = body
        .get("data")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|item| {
            let attributes = item.get("attributes")?;
            let address = text(attributes.get("address"))?;
            let dex_id = item
                .pointer("/relationships/dex/data/id")
                .and_then(Value::as_str);
            let transactions = attributes
                .get("transactions")
                .and_then(|value| value.get(window));
            let windows = ["m5", "m15", "m30", "h1", "h6", "h24"]
                .iter()
                .filter_map(|name| {
                    let transactions = attributes
                        .get("transactions")
                        .and_then(|value| value.get(*name));
                    let volume_usd = attributes
                        .get("volume_usd")
                        .and_then(|value| value.get(*name))
                        .and_then(number_from_value);
                    let price_change_pct = attributes
                        .get("price_change_percentage")
                        .and_then(|value| value.get(*name))
                        .and_then(number_from_value);
                    if transactions.is_none() && volume_usd.is_none() && price_change_pct.is_none()
                    {
                        return None;
                    }
                    Some((
                        (*name).to_owned(),
                        InsightPoolWindow {
                            volume_usd,
                            price_change_pct,
                            buys: transactions
                                .and_then(|value| value.get("buys"))
                                .and_then(Value::as_u64),
                            sells: transactions
                                .and_then(|value| value.get("sells"))
                                .and_then(Value::as_u64),
                            unique_traders: transactions
                                .and_then(|value| value.get("unique_traders"))
                                .and_then(Value::as_u64),
                        },
                    ))
                })
                .collect();
            Some(InsightPool {
                address,
                name: text(attributes.get("name")),
                dex: dex_id
                    .and_then(|id| dexes.get(id).copied())
                    .or(dex_id)
                    .map(str::to_owned),
                reserve_usd: attributes.get("reserve_in_usd").and_then(number_from_value),
                price_usd: attributes
                    .get("token_price_usd")
                    .or_else(|| attributes.get("base_token_price_usd"))
                    .and_then(number_from_value),
                price_change_pct: attributes
                    .get("price_change_percentage")
                    .and_then(|value| value.get(window))
                    .and_then(number_from_value),
                volume_usd: attributes
                    .get("volume_usd")
                    .and_then(|value| value.get(window))
                    .and_then(number_from_value),
                buys: transactions
                    .and_then(|value| value.get("buys"))
                    .and_then(Value::as_u64),
                sells: transactions
                    .and_then(|value| value.get("sells"))
                    .and_then(Value::as_u64),
                unique_traders: transactions
                    .and_then(|value| value.get("unique_traders"))
                    .and_then(Value::as_u64),
                pool_created_at: attributes
                    .get("pool_created_at")
                    .and_then(Value::as_str)
                    .and_then(parse_iso8601),
                windows,
            })
        })
        .collect();

    pools.sort_by(|left, right| {
        right
            .reserve_usd
            .unwrap_or(0.0)
            .partial_cmp(&left.reserve_usd.unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    pools
}

pub fn parse_traders(body: &Value) -> Vec<InsightTrader> {
    let mut traders: Vec<InsightTrader> = body
        .pointer("/data/attributes/traders")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let address = text(entry.get("address"))?;
            Some(InsightTrader {
                address,
                realized_pnl_usd: entry.get("realized_pnl_usd").and_then(number_from_value),
                unrealized_pnl_usd: entry.get("unrealized_pnl_usd").and_then(number_from_value),
                token_balance: entry.get("token_balance").and_then(number_from_value),
                average_buy_price_usd: entry
                    .get("average_buy_price_usd")
                    .and_then(number_from_value),
                average_sell_price_usd: entry
                    .get("average_sell_price_usd")
                    .and_then(number_from_value),
                total_buy_count: integer(entry.get("total_buy_count")),
                total_sell_count: integer(entry.get("total_sell_count")),
                total_buy_usd: entry.get("total_buy_usd").and_then(number_from_value),
                total_sell_usd: entry.get("total_sell_usd").and_then(number_from_value),
                explorer_url: text(entry.get("explorer_url")),
            })
        })
        .collect();

    traders.sort_by(|left, right| {
        right
            .realized_pnl_usd
            .unwrap_or(0.0)
            .partial_cmp(&left.realized_pnl_usd.unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    traders
}

pub fn parse_trades(body: &Value, address: &str, since: u64) -> Vec<InsightTrade> {
    let mut trades: Vec<InsightTrade> = body
        .get("data")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let attributes = entry.get("attributes")?;
            let timestamp = attributes
                .get("block_timestamp")
                .and_then(Value::as_str)
                .and_then(parse_iso8601)?;
            if timestamp < since {
                return None;
            }
            let from_token_address = text(attributes.get("from_token_address"));
            let price = if from_token_address.as_deref() == Some(address) {
                attributes
                    .get("price_from_in_usd")
                    .and_then(number_from_value)
            } else {
                attributes
                    .get("price_to_in_usd")
                    .and_then(number_from_value)
            };
            Some(InsightTrade {
                tx_hash: text(attributes.get("tx_hash")),
                timestamp,
                kind: text(attributes.get("kind")),
                volume_usd: attributes.get("volume_in_usd").and_then(number_from_value),
                price_usd: price,
                dex: text(attributes.get("pool_dex")),
                pool_address: text(attributes.get("pool_address")),
                from_token_address,
                to_token_address: text(attributes.get("to_token_address")),
                from_amount: attributes
                    .get("from_token_amount")
                    .and_then(number_from_value),
                to_amount: attributes
                    .get("to_token_amount")
                    .and_then(number_from_value),
                tx_from_address: text(attributes.get("tx_from_address")),
            })
        })
        .collect();

    trades.sort_by_key(|trade| std::cmp::Reverse(trade.timestamp));
    trades
}

pub fn parse_news(body: &Value) -> Vec<InsightNews> {
    let items = body
        .as_array()
        .or_else(|| body.get("data").and_then(Value::as_array));
    let mut news: Vec<InsightNews> = items
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let title = text(entry.get("title"))?;
            let url = text(entry.get("url"))?;
            let posted_at = entry
                .get("posted_at")
                .and_then(Value::as_str)
                .and_then(parse_iso8601)?;
            Some(InsightNews {
                title,
                url,
                image: text(entry.get("image")),
                author: text(entry.get("author")),
                source: text(entry.get("source_name").or_else(|| entry.get("source"))),
                posted_at,
                related_coin_ids: text_list(entry.get("related_coin_ids"), 8),
            })
        })
        .collect();

    news.sort_by_key(|item| std::cmp::Reverse(item.posted_at));
    news
}

pub fn parse_rwa_asset(body: &Value, tickers: Option<&Value>) -> Option<InsightRwa> {
    let asset = body.as_object()?;
    let id = text(asset.get("id"))?;
    let name = text(asset.get("name"))?;
    let market_data = asset.get("tokenized_market_data");
    let market = market_data.map(|data| InsightRwaMarketData {
        price_usd: data.get("current_price").and_then(number_from_value),
        market_cap: data.get("market_cap").and_then(number_from_value),
        volume_24h: data.get("total_volume").and_then(number_from_value),
        change_24h: data
            .get("price_change_percentage_24h")
            .and_then(number_from_value),
        high_24h: data.get("high_24h").and_then(number_from_value),
        low_24h: data.get("low_24h").and_then(number_from_value),
    });

    let tokens = asset
        .get("tokens")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|token| {
            let id = text(token.get("id"))?;
            let platforms = token
                .get("platforms")
                .and_then(Value::as_object)
                .map(|values| {
                    values
                        .iter()
                        .filter_map(|(key, value)| Some((key.clone(), value.as_str()?.to_owned())))
                        .collect::<BTreeMap<_, _>>()
                })
                .unwrap_or_default();
            Some(InsightRwaToken {
                id,
                symbol: text(token.get("symbol")),
                name: text(token.get("name")),
                issuer: token.get("issuer_details").and_then(|issuer| {
                    Some(InsightIssuer {
                        id: text(issuer.get("id"))?,
                        name: text(issuer.get("name")),
                    })
                }),
                solana_address: platforms.get("solana").cloned(),
                platforms,
            })
        })
        .collect();

    let mut markets: Vec<InsightRwaMarket> = tickers
        .and_then(|body| body.get("tickers"))
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .map(|ticker| InsightRwaMarket {
            market: ticker
                .pointer("/market/name")
                .and_then(Value::as_str)
                .map(str::to_owned),
            market_logo: ticker
                .pointer("/market/logo")
                .and_then(Value::as_str)
                .map(str::to_owned),
            base: text(ticker.get("base")),
            target: text(ticker.get("target")),
            price_usd: ticker
                .pointer("/converted_last/usd")
                .and_then(number_from_value),
            volume_usd: ticker
                .pointer("/converted_volume/usd")
                .and_then(number_from_value),
            trade_url: text(ticker.get("trade_url")),
            coin_id: text(ticker.get("coin_id")),
        })
        .collect();
    markets.sort_by(|left, right| {
        right
            .volume_usd
            .unwrap_or(0.0)
            .partial_cmp(&left.volume_usd.unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    Some(InsightRwa {
        id,
        name,
        symbol: text(asset.get("symbol")),
        asset_type: text(asset.get("asset_type")),
        image: text(asset.get("image")),
        market,
        tokens,
        markets,
        off_hours: None,
    })
}

fn unix_seconds(value: &Value) -> Option<u64> {
    let raw = value.as_u64()?;
    Some(if raw > 10_000_000_000 {
        raw / 1_000
    } else {
        raw
    })
}

fn nyse_open(timestamp: u64) -> bool {
    let weekday = (timestamp / 86_400) % 7;
    if weekday == 2 || weekday == 3 {
        return false;
    }
    let seconds = timestamp % 86_400;
    (14 * 3_600 + 30 * 60..21 * 3_600).contains(&seconds)
}

/// Summarize a 30-day hourly price chart into NYSE open and closed moves.
/// The session clock is regular US hours in EST (weekends excluded, holidays
/// not excluded).
pub fn parse_off_hours(body: &Value) -> Option<InsightOffHours> {
    let prices = body.get("prices")?.as_array()?;
    let mut open_count = 0u64;
    let mut closed_count = 0u64;
    let mut open_sum = 0.0;
    let mut closed_sum = 0.0;
    let mut open_max = 0.0f64;
    let mut closed_max = 0.0f64;
    let mut closed_moves = Vec::new();

    for pair in prices.windows(2) {
        let previous = pair.first()?.get(1).and_then(number_from_value)?;
        let current = pair.get(1)?.get(1).and_then(number_from_value)?;
        let timestamp = pair.get(1)?.get(0).and_then(unix_seconds)?;
        if previous <= 0.0 || current <= 0.0 {
            continue;
        }
        let change = (current / previous - 1.0) * 100.0;
        if !change.is_finite() {
            continue;
        }
        let abs = change.abs();
        if nyse_open(timestamp) {
            open_count = open_count.saturating_add(1);
            open_sum += abs;
            open_max = open_max.max(abs);
        } else {
            closed_count = closed_count.saturating_add(1);
            closed_sum += abs;
            closed_max = closed_max.max(abs);
            closed_moves.push(InsightOffHoursMove {
                timestamp,
                change_pct: change,
                session: "closed".to_owned(),
            });
        }
    }

    if open_count == 0 && closed_count == 0 {
        return None;
    }
    closed_moves.sort_by(|left, right| {
        right
            .change_pct
            .abs()
            .partial_cmp(&left.change_pct.abs())
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    closed_moves.truncate(5);

    Some(InsightOffHours {
        open_hours: open_count,
        closed_hours: closed_count,
        open_avg_abs_pct: (open_count > 0).then_some(open_sum / open_count as f64),
        closed_avg_abs_pct: (closed_count > 0).then_some(closed_sum / closed_count as f64),
        open_max_abs_pct: (open_count > 0).then_some(open_max),
        closed_max_abs_pct: (closed_count > 0).then_some(closed_max),
        largest_closed: closed_moves,
    })
}

pub fn parse_global(body: &Value) -> Option<InsightGlobal> {
    let data = body.get("data")?;
    Some(InsightGlobal {
        total_market_cap_usd: data
            .pointer("/total_market_cap/usd")
            .and_then(number_from_value),
        total_volume_usd: data
            .pointer("/total_volume/usd")
            .and_then(number_from_value),
        market_cap_change_percentage_24h_usd: data
            .get("market_cap_change_percentage_24h_usd")
            .and_then(number_from_value),
        btc_dominance: data
            .pointer("/market_cap_percentage/btc")
            .and_then(number_from_value),
        eth_dominance: data
            .pointer("/market_cap_percentage/eth")
            .and_then(number_from_value),
        active_cryptocurrencies: data.get("active_cryptocurrencies").and_then(Value::as_u64),
    })
}

fn parse_mover(entry: &Value) -> Option<InsightMover> {
    Some(InsightMover {
        id: text(entry.get("id"))?,
        name: text(entry.get("name"))?,
        symbol: text(entry.get("symbol"))?,
        image: text(entry.get("image")),
        price_usd: entry
            .get("current_price")
            .or_else(|| entry.get("usd"))
            .and_then(number_from_value),
        change_24h: entry
            .get("price_change_percentage_24h")
            .or_else(|| entry.get("usd_24h_change"))
            .and_then(number_from_value),
        market_cap: entry.get("market_cap").and_then(number_from_value),
    })
}

pub fn parse_movers(body: &Value) -> (Vec<InsightMover>, Vec<InsightMover>) {
    let list = |key: &str| {
        body.get(key)
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(parse_mover)
            .take(5)
            .collect::<Vec<_>>()
    };
    (list("top_gainers"), list("top_losers"))
}

pub fn parse_trending(body: &Value) -> Vec<InsightTrending> {
    body.get("coins")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            let item = entry.get("item")?;
            let data = item.get("data");
            let change = data
                .and_then(|value| value.get("price_change_percentage_24h"))
                .and_then(|value| {
                    value
                        .get("usd")
                        .and_then(number_from_value)
                        .or_else(|| number_from_value(value))
                });
            Some(InsightTrending {
                id: text(item.get("id"))?,
                name: text(item.get("name"))?,
                symbol: text(item.get("symbol"))?,
                image: text(item.get("thumb")),
                market_cap_rank: integer(item.get("market_cap_rank")),
                price_usd: data
                    .and_then(|value| value.get("price"))
                    .and_then(number_from_value),
                change_24h: change,
            })
        })
        .take(6)
        .collect()
}

/// Return the RWA asset ids that could match a token's symbol or name.
/// The caller still has to confirm the exact Solana mint in the asset's tokens.
pub fn rwa_candidate_ids(list: &Value, symbol: &str, name: &str) -> Vec<String> {
    let items = list
        .as_array()
        .or_else(|| list.get("data").and_then(Value::as_array));
    let Some(items) = items else {
        return Vec::new();
    };

    let normalized = symbol.trim().trim_start_matches('$').to_ascii_lowercase();
    if normalized.is_empty() {
        return Vec::new();
    }
    let mut symbols = vec![normalized.clone()];
    for suffix in ["x", "on"] {
        if normalized.ends_with(suffix) && normalized.len() > suffix.len() + 2 {
            symbols.push(normalized[..normalized.len() - suffix.len()].to_owned());
        }
    }

    let mut ids = Vec::new();
    for item in items {
        let Some(id) = item.get("id").and_then(Value::as_str) else {
            continue;
        };
        let entry_symbol = item
            .get("symbol")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_ascii_lowercase();
        if symbols.iter().any(|candidate| candidate == &entry_symbol) {
            ids.push(id.to_owned());
        }
    }
    if !ids.is_empty() {
        return ids;
    }

    let name_key = name
        .to_ascii_lowercase()
        .replace("xstock", "")
        .replace("tokenized stock", "")
        .replace("ondo", "")
        .trim()
        .to_owned();
    if name_key.len() < 3 {
        return ids;
    }
    for item in items {
        let Some(id) = item.get("id").and_then(Value::as_str) else {
            continue;
        };
        let entry_name = item
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_ascii_lowercase();
        if entry_name.starts_with(&name_key) || entry_name.contains(&name_key) {
            ids.push(id.to_owned());
            if ids.len() == 4 {
                break;
            }
        }
    }
    ids
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_token_and_coin_market() {
        let info = json!({
            "data": { "attributes": {
                "name": "Alphabet xStock",
                "symbol": "GOOGLx",
                "image_url": "https://img.test/googl.png",
                "description": "\"A tokenized share of Alphabet.\"",
                "categories": ["Tokenized Stocks", "RWA"],
                "websites": ["https://xstocks.com"],
                "twitter_handle": "xStocksFi",
                "telegram_handle": "xstocksfi",
                "gt_verified": true,
                "coingecko_coin_id": "alphabet-xstock",
                "gt_score_details": {
                    "pool": 34.286,
                    "transaction": 64.0,
                    "creation": 100.0,
                    "info": 100.0,
                    "holders": 87.5
                }
            } }
        });
        let facts = TokenFacts {
            address: "mint".to_owned(),
            price_usd: Some(270.0),
            change_24h: Some(-0.4),
            liquidity_usd: Some(204_000.0),
            volume_24h: Some(308_000.0),
            ..TokenFacts::default()
        };
        let coin = json!({ "market_data": {
            "current_price": { "usd": 271.7 },
            "market_cap": { "usd": 199_000_000.0 },
            "fully_diluted_valuation": { "usd": 210_000_000.0 },
            "total_volume": { "usd": 18_000_000.0 },
            "price_change_percentage_24h": -0.15,
            "high_24h": { "usd": 272.0 },
            "low_24h": { "usd": 269.0 }
        } });

        let token = parse_token("mint", &info).expect("token");
        assert_eq!(token.name.as_deref(), Some("Alphabet xStock"));
        assert_eq!(
            token.description.as_deref(),
            Some("A tokenized share of Alphabet.")
        );
        assert_eq!(token.categories.len(), 2);
        assert!(token.gt_verified);
        assert_eq!(token.gt_score_details.get("pool"), Some(&34.286));
        assert_eq!(token.gt_score_details.get("holders"), Some(&87.5));

        let market = parse_market(&facts, Some(&coin));
        assert_eq!(market.price_usd, Some(270.0));
        assert_eq!(market.market_cap, Some(199_000_000.0));
        assert_eq!(market.change_24h, Some(-0.4));
        assert_eq!(market.liquidity_usd, Some(204_000.0));
    }

    #[test]
    fn parses_holder_distribution_and_top_holders() {
        let info = json!({ "data": { "attributes": { "holders": {
            "count": 66_640,
            "distribution_percentage": {
                "top_10": "67.244",
                "11_20": "13.3606",
                "21_40": "6.2487",
                "rest": "13.1467"
            },
            "last_updated": "2026-12-14T05:24:47Z"
        } } } });
        let top = json!({ "data": { "attributes": {
            "last_updated_at": "2026-12-14T05:24:47.220Z",
            "holders": [
                { "rank": 1, "address": "holder-1", "label": null, "amount": "28712.7", "percentage": "17.9", "value": "7806350.04" }
            ]
        } } });

        let holders = parse_holders(&info, Some(&top));
        assert_eq!(holders.count, Some(66_640));
        assert_eq!(holders.top_10_pct, Some(67.244));
        assert_eq!(
            holders
                .distribution
                .as_ref()
                .and_then(|value| value.next_10),
            Some(13.3606)
        );
        assert_eq!(holders.top.len(), 1);
        assert_eq!(holders.top[0].amount, Some(28_712.7));
        assert!(holders.updated_at.is_some());
    }

    #[test]
    fn parses_pools_for_the_selected_window() {
        let body = json!({
            "data": [{
                "attributes": {
                    "address": "pool-1",
                    "name": "GOOGLx / USDC",
                    "reserve_in_usd": "204683.7038",
                    "base_token_price_usd": "271.8787549607",
                    "price_change_percentage": { "m15": "0.14", "h1": "0.02" },
                    "volume_usd": { "m15": "988.89", "h1": "7539.36" },
                    "transactions": {
                        "m15": { "buys": 3, "sells": 32, "unique_traders": 20 },
                        "h1": { "buys": 35, "sells": 68, "unique_traders": 42 }
                    },
                    "pool_created_at": "2026-01-02T10:00:00Z"
                },
                "relationships": { "dex": { "data": { "id": "orca", "type": "dex" } } }
            }],
            "included": [{ "id": "orca", "type": "dex", "attributes": { "name": "Orca" } }]
        });

        let pools = parse_pools(&body, "m15");
        assert_eq!(pools.len(), 1);
        assert_eq!(pools[0].dex.as_deref(), Some("Orca"));
        assert_eq!(pools[0].volume_usd, Some(988.89));
        assert_eq!(pools[0].buys, Some(3));
        assert_eq!(pools[0].sells, Some(32));
        assert_eq!(pools[0].price_change_pct, Some(0.14));
        assert_eq!(
            pools[0]
                .windows
                .get("m15")
                .and_then(|window| window.volume_usd),
            Some(988.89)
        );
        assert_eq!(
            pools[0].windows.get("h1").and_then(|window| window.buys),
            Some(35)
        );
        assert!(!pools[0].windows.contains_key("h24"));
    }

    #[test]
    fn parses_traders_and_windowed_trades() {
        let traders = json!({ "data": { "attributes": { "traders": [{
            "address": "trader-1",
            "realized_pnl_usd": "3416324.21",
            "unrealized_pnl_usd": null,
            "token_balance": null,
            "average_buy_price_usd": "358.82",
            "average_sell_price_usd": "323.87",
            "total_buy_count": 4518,
            "total_sell_count": 14431,
            "total_buy_usd": "2025142.40",
            "total_sell_usd": "5441466.62",
            "explorer_url": "https://solscan.io/account/trader-1"
        }] } } });

        let parsed = parse_traders(&traders);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].realized_pnl_usd, Some(3_416_324.21));
        assert_eq!(parsed[0].total_buy_count, Some(4518));

        let body = json!({ "data": [
            { "attributes": {
                "block_timestamp": "2026-12-14T05:30:56Z",
                "tx_hash": "tx-1",
                "kind": "sell",
                "volume_in_usd": "21.17",
                "price_from_in_usd": "271.87",
                "price_to_in_usd": "1.0",
                "from_token_address": "mint",
                "to_token_address": "usdc",
                "from_token_amount": "0.03",
                "to_token_amount": "10.0",
                "pool_dex": "orca",
                "pool_address": "pool-1",
                "tx_from_address": "wallet-1"
            } },
            { "attributes": {
                "block_timestamp": "2026-12-01T00:00:00Z",
                "tx_hash": "old",
                "kind": "buy",
                "volume_in_usd": "1"
            } }
        ] });

        let since = parse_iso8601("2026-12-14T00:00:00Z").expect("since");
        let trades = parse_trades(&body, "mint", since);
        assert_eq!(trades.len(), 1);
        assert_eq!(trades[0].tx_hash.as_deref(), Some("tx-1"));
        assert_eq!(trades[0].price_usd, Some(271.87));
        assert_eq!(trades[0].dex.as_deref(), Some("orca"));
    }

    #[test]
    fn parses_news_and_rwa_asset_with_issuers() {
        let news_body = json!([{
            "title": "Alphabet xStock adjustment",
            "url": "https://news.test/1",
            "image": "https://img.test/news.png",
            "author": "kucoin",
            "source_name": "Tree News",
            "posted_at": "2026-12-05T00:38:00Z",
            "related_coin_ids": ["alphabet-xstock"]
        }]);
        let news = parse_news(&news_body);
        assert_eq!(news.len(), 1);
        assert_eq!(news[0].source.as_deref(), Some("Tree News"));
        assert_eq!(news[0].related_coin_ids.len(), 1);

        let asset = json!({
            "id": "alphabet-class-a",
            "name": "Alphabet Class A",
            "symbol": "googl",
            "asset_type": "stock",
            "image": "https://img.test/googl.png",
            "tokenized_market_data": {
                "current_price": 270.8,
                "market_cap": 199_107_953.0,
                "total_volume": 18_043_030.0,
                "price_change_percentage_24h": -0.15,
                "high_24h": 271.5,
                "low_24h": 269.7
            },
            "tokens": [{
                "id": "alphabet-xstock",
                "symbol": "googlx",
                "name": "Alphabet xStock",
                "platforms": { "solana": "mint", "ethereum": "0xabc" },
                "issuer_details": { "id": "xstocks-ecosystem", "name": "xStocks" }
            }]
        });
        let tickers = json!({ "tickers": [{
            "base": "mint",
            "target": "usdc",
            "market": { "name": "Orca", "logo": "https://img.test/orca.png" },
            "converted_last": { "usd": 271.0 },
            "converted_volume": { "usd": 6095.0 },
            "trade_url": "https://trade.test/1",
            "coin_id": "alphabet-xstock"
        }] });

        let rwa = parse_rwa_asset(&asset, Some(&tickers)).expect("rwa");
        assert_eq!(rwa.id, "alphabet-class-a");
        assert_eq!(
            rwa.tokens[0].issuer.as_ref().unwrap().name.as_deref(),
            Some("xStocks")
        );
        assert_eq!(rwa.tokens[0].solana_address.as_deref(), Some("mint"));
        assert_eq!(rwa.markets[0].price_usd, Some(271.0));
        assert_eq!(rwa.market.as_ref().unwrap().market_cap, Some(199_107_953.0));
    }

    #[test]
    fn parses_off_hours_and_market_context() {
        let open_chart = json!({ "prices": [
            [1_797_260_400_000u64, 100.0],
            [1_797_264_000_000u64, 110.0]
        ] });
        let open = parse_off_hours(&open_chart).expect("open hours");
        assert_eq!(open.open_hours, 1);
        assert!((open.open_avg_abs_pct.unwrap() - 10.0).abs() < 1e-9);
        assert!(open.largest_closed.is_empty());

        let closed_chart = json!({ "prices": [
            [1_797_087_600_000u64, 100.0],
            [1_797_091_200_000u64, 90.0]
        ] });
        let closed = parse_off_hours(&closed_chart).expect("closed hours");
        assert_eq!(closed.closed_hours, 1);
        assert!((closed.closed_avg_abs_pct.unwrap() - 10.0).abs() < 1e-9);
        assert_eq!(closed.largest_closed.len(), 1);
        assert!((closed.largest_closed[0].change_pct + 10.0).abs() < 1e-9);

        let global = parse_global(&json!({ "data": {
            "total_market_cap": { "usd": 2_400_000_000_000.0 },
            "total_volume": { "usd": 90_000_000_000.0 },
            "market_cap_change_percentage_24h_usd": 1.5,
            "market_cap_percentage": { "btc": 55.2, "eth": 12.1 },
            "active_cryptocurrencies": 18_000
        } }))
        .expect("global");
        assert_eq!(global.btc_dominance, Some(55.2));
        assert_eq!(global.active_cryptocurrencies, Some(18_000));

        let movers = parse_movers(&json!({
            "top_gainers": [{
                "id": "a", "name": "A", "symbol": "A", "image": "https://img.test/a.png",
                "usd": 1.0, "usd_24h_change": 20.0
            }],
            "top_losers": [{
                "id": "b", "name": "B", "symbol": "B",
                "usd": 2.0, "usd_24h_change": -20.0
            }]
        }));
        assert_eq!(movers.0[0].change_24h, Some(20.0));
        assert_eq!(movers.1[0].symbol, "B");

        let trending = parse_trending(&json!({ "coins": [{
            "item": {
                "id": "c", "name": "C", "symbol": "C", "thumb": "https://img.test/c.png",
                "market_cap_rank": 12,
                "data": { "price": 3.0, "price_change_percentage_24h": { "usd": 5.0 } }
            }
        }] }));
        assert_eq!(trending[0].market_cap_rank, Some(12));
        assert_eq!(trending[0].change_24h, Some(5.0));
    }

    #[test]
    fn finds_rwa_candidates_by_symbol_then_name() {
        let list = json!([
            { "id": "alphabet-class-a", "name": "Alphabet Class A", "symbol": "googl" },
            { "id": "alphabet-class-c", "name": "Alphabet Class C", "symbol": "goog" }
        ]);

        assert_eq!(
            rwa_candidate_ids(&list, "GOOGLx", "Alphabet xStock"),
            vec!["alphabet-class-a"]
        );
        assert_eq!(
            rwa_candidate_ids(&list, "unknown", "Alphabet xStock"),
            vec!["alphabet-class-a", "alphabet-class-c"]
        );
    }

    #[test]
    fn token_insight_serializes_one_headlines_list() {
        let value = serde_json::to_value(TokenInsight::default()).unwrap();
        assert!(value.get("news").is_some());
        assert!(value.get("news_latest").is_none());
    }
}
