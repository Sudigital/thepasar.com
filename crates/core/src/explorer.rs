use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::insights::InsightReceipt;
use crate::market::{number_from_value, parse_iso8601};

pub const MAX_EXPLORER_TOKENS: usize = 12;
pub const MAX_EXPLORER_POOLS: usize = 10;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExplorerToken {
    pub address: String,
    pub name: Option<String>,
    pub symbol: Option<String>,
    pub image: Option<String>,
    pub coingecko_coin_id: Option<String>,
    pub price_usd: Option<f64>,
    pub change_24h: Option<f64>,
    pub liquidity_usd: Option<f64>,
    pub volume_24h: Option<f64>,
    pub buys_24h: Option<u64>,
    pub sells_24h: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExplorerPool {
    pub address: String,
    pub name: Option<String>,
    pub dex: Option<String>,
    pub base_address: Option<String>,
    pub base_symbol: Option<String>,
    pub quote_symbol: Option<String>,
    pub reserve_usd: Option<f64>,
    pub volume_24h: Option<f64>,
    pub change_24h: Option<f64>,
    pub buys_24h: Option<u64>,
    pub sells_24h: Option<u64>,
    pub pool_created_at: Option<u64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ExplorerBoard {
    pub tokens: Vec<ExplorerToken>,
    pub pools: Vec<ExplorerPool>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ExplorerFeed {
    pub tokens: Vec<ExplorerToken>,
    pub pools: Vec<ExplorerPool>,
    pub receipt: InsightReceipt,
    pub fetched_at: u64,
}

fn text(value: Option<&Value>) -> Option<String> {
    let raw = value?.as_str()?.trim();
    (!raw.is_empty()).then(|| raw.to_owned())
}

fn count(value: Option<&Value>) -> Option<u64> {
    value.and_then(|value| {
        value
            .as_u64()
            .or_else(|| value.as_str().and_then(|raw| raw.trim().parse().ok()))
    })
}

fn add_option(target: &mut Option<f64>, value: Option<f64>) {
    if let Some(value) = value {
        *target = Some(target.unwrap_or(0.0) + value);
    }
}

fn add_count(target: &mut Option<u64>, value: Option<u64>) {
    if let Some(value) = value {
        *target = Some(target.unwrap_or(0) + value);
    }
}

fn included_lookup<'a>(body: &'a Value, kind: &str) -> HashMap<String, &'a Value> {
    let mut map = HashMap::new();
    let Some(entries) = body.get("included").and_then(Value::as_array) else {
        return map;
    };
    for entry in entries {
        if entry.get("type").and_then(Value::as_str) != Some(kind) {
            continue;
        }
        let Some(id) = entry.get("id").and_then(Value::as_str) else {
            continue;
        };
        let Some(attributes) = entry.get("attributes") else {
            continue;
        };
        map.insert(id.to_owned(), attributes);
    }
    map
}

fn relationship_id<'a>(pool: &'a Value, key: &str) -> Option<&'a str> {
    pool.pointer(&format!("/relationships/{key}/data/id"))
        .and_then(Value::as_str)
}

/// Normalize CoinGecko pool lists (Solana trending pools or pool search)
/// into one explorer board: base tokens with aggregated pool metrics and the
/// ranked pools that produced them.
pub fn parse_explorer(body: &Value) -> ExplorerBoard {
    let tokens_by_id = included_lookup(body, "token");
    let dexes_by_id = included_lookup(body, "dex");
    let entries = body
        .get("data")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut board = ExplorerBoard::default();
    let mut token_index: HashMap<String, usize> = HashMap::new();

    for pool in &entries {
        if board.pools.len() >= MAX_EXPLORER_POOLS {
            break;
        }
        let attributes = pool.get("attributes").cloned().unwrap_or(Value::Null);
        let base_token = relationship_id(pool, "base_token").and_then(|id| tokens_by_id.get(id));
        let Some(base_token) = base_token else {
            continue;
        };
        let Some(address) = text(base_token.get("address")) else {
            continue;
        };
        let quote_token = relationship_id(pool, "quote_token").and_then(|id| tokens_by_id.get(id));
        let dex = relationship_id(pool, "dex")
            .and_then(|id| dexes_by_id.get(id))
            .and_then(|attributes| text(attributes.get("name")))
            .or_else(|| {
                pool.pointer("/relationships/dex/data/id")
                    .and_then(Value::as_str)
                    .map(str::to_owned)
            });

        let reserve = attributes.get("reserve_in_usd").and_then(number_from_value);
        let volume = attributes
            .pointer("/volume_usd/h24")
            .and_then(number_from_value);
        let change = attributes
            .pointer("/price_change_percentage/h24")
            .and_then(number_from_value);
        let buys = count(attributes.pointer("/transactions/h24/buys"));
        let sells = count(attributes.pointer("/transactions/h24/sells"));
        let price = attributes
            .get("base_token_price_usd")
            .and_then(number_from_value);
        let created_at = attributes
            .get("pool_created_at")
            .and_then(Value::as_str)
            .and_then(parse_iso8601);
        let pool_address = text(attributes.get("address"))
            .or_else(|| {
                pool.get("id")
                    .and_then(Value::as_str)
                    .map(|id| id.trim_start_matches("solana_").to_owned())
            })
            .unwrap_or_default();
        let base_symbol = text(base_token.get("symbol"));
        let quote_symbol = quote_token.and_then(|token| text(token.get("symbol")));

        if let Some(index) = token_index.get(&address).copied() {
            let token = &mut board.tokens[index];
            add_option(&mut token.liquidity_usd, reserve);
            add_option(&mut token.volume_24h, volume);
            add_count(&mut token.buys_24h, buys);
            add_count(&mut token.sells_24h, sells);
        } else if board.tokens.len() < MAX_EXPLORER_TOKENS {
            token_index.insert(address.clone(), board.tokens.len());
            board.tokens.push(ExplorerToken {
                address: address.clone(),
                name: text(base_token.get("name")),
                symbol: base_symbol.clone(),
                image: text(base_token.get("image_url")),
                coingecko_coin_id: text(base_token.get("coingecko_coin_id")),
                price_usd: price,
                change_24h: change,
                liquidity_usd: reserve,
                volume_24h: volume,
                buys_24h: buys,
                sells_24h: sells,
            });
        }

        board.pools.push(ExplorerPool {
            address: pool_address,
            name: text(attributes.get("name")),
            dex,
            base_address: Some(address),
            base_symbol,
            quote_symbol,
            reserve_usd: reserve,
            volume_24h: volume,
            change_24h: change,
            buys_24h: buys,
            sells_24h: sells,
            pool_created_at: created_at,
        });
    }

    board
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn fixture() -> Value {
        json!({
            "data": [
                {
                    "id": "solana_pool-a",
                    "type": "pool",
                    "attributes": {
                        "address": "pool-a",
                        "name": "TWO / SOL",
                        "base_token_price_usd": "0.003",
                        "pool_created_at": "2026-12-09T12:10:13Z",
                        "reserve_in_usd": "153289.86",
                        "volume_usd": { "h24": "1777876.15" },
                        "price_change_percentage": { "h24": "52.087" },
                        "transactions": { "h24": { "buys": 11120, "sells": 9792 } }
                    },
                    "relationships": {
                        "base_token": { "data": { "id": "solana_mint-two", "type": "token" } },
                        "quote_token": { "data": { "id": "solana_mint-sol", "type": "token" } },
                        "dex": { "data": { "id": "pumpswap", "type": "dex" } }
                    }
                },
                {
                    "id": "solana_pool-b",
                    "type": "pool",
                    "attributes": {
                        "address": "pool-b",
                        "name": "TWO / USDC",
                        "reserve_in_usd": "50000",
                        "volume_usd": { "h24": "250000" },
                        "price_change_percentage": { "h24": "48.0" },
                        "transactions": { "h24": { "buys": 100, "sells": 120 } }
                    },
                    "relationships": {
                        "base_token": { "data": { "id": "solana_mint-two", "type": "token" } },
                        "quote_token": { "data": { "id": "solana_mint-usdc", "type": "token" } },
                        "dex": { "data": { "id": "orca", "type": "dex" } }
                    }
                },
                {
                    "id": "solana_pool-c",
                    "type": "pool",
                    "attributes": { "name": "Missing base" },
                    "relationships": {}
                }
            ],
            "included": [
                {
                    "id": "solana_mint-two",
                    "type": "token",
                    "attributes": {
                        "address": "mint-two",
                        "name": "TwoStrangers",
                        "symbol": "TWO",
                        "image_url": "https://img.test/two.png",
                        "coingecko_coin_id": "twostrangers"
                    }
                },
                {
                    "id": "solana_mint-sol",
                    "type": "token",
                    "attributes": { "address": "mint-sol", "symbol": "SOL" }
                },
                {
                    "id": "solana_mint-usdc",
                    "type": "token",
                    "attributes": { "address": "mint-usdc", "symbol": "USDC" }
                },
                { "id": "pumpswap", "type": "dex", "attributes": { "name": "PumpSwap" } },
                { "id": "orca", "type": "dex", "attributes": { "name": "Orca" } }
            ]
        })
    }

    #[test]
    fn aggregates_pools_into_one_base_token_row() {
        let board = parse_explorer(&fixture());
        assert_eq!(board.tokens.len(), 1);
        let token = &board.tokens[0];
        assert_eq!(token.address, "mint-two");
        assert_eq!(token.symbol.as_deref(), Some("TWO"));
        assert_eq!(token.name.as_deref(), Some("TwoStrangers"));
        assert_eq!(token.price_usd, Some(0.003));
        assert_eq!(token.change_24h, Some(52.087));
        assert_eq!(token.liquidity_usd, Some(203_289.86));
        assert_eq!(token.volume_24h, Some(2_027_876.15));
        assert_eq!(token.buys_24h, Some(11_220));
        assert_eq!(token.sells_24h, Some(9_912));
    }

    #[test]
    fn keeps_pool_rows_with_dex_and_quotes_and_skips_orphans() {
        let board = parse_explorer(&fixture());
        assert_eq!(board.pools.len(), 2);
        assert_eq!(board.pools[0].address, "pool-a");
        assert_eq!(board.pools[0].dex.as_deref(), Some("PumpSwap"));
        assert_eq!(board.pools[0].quote_symbol.as_deref(), Some("SOL"));
        assert_eq!(board.pools[0].reserve_usd, Some(153_289.86));
        assert_eq!(board.pools[0].pool_created_at, Some(1_796_818_213));
        assert_eq!(board.pools[1].dex.as_deref(), Some("Orca"));
        assert_eq!(board.pools[1].base_address.as_deref(), Some("mint-two"));
    }

    #[test]
    fn bounds_tokens_and_pools() {
        let mut data = Vec::new();
        let mut included = Vec::new();
        for index in 0..20 {
            let mint = format!("mint-{index}");
            let id = format!("solana_{mint}");
            data.push(json!({
                "id": format!("solana_pool-{index}"),
                "type": "pool",
                "attributes": {
                    "address": format!("pool-{index}"),
                    "name": format!("TOKEN{index} / SOL"),
                    "reserve_in_usd": "1000",
                    "volume_usd": { "h24": "100" }
                },
                "relationships": {
                    "base_token": { "data": { "id": id, "type": "token" } }
                }
            }));
            included.push(json!({
                "id": id,
                "type": "token",
                "attributes": { "address": mint, "symbol": format!("T{index}") }
            }));
        }
        let board = parse_explorer(&json!({ "data": data, "included": included }));
        assert!(board.tokens.len() <= MAX_EXPLORER_TOKENS);
        assert_eq!(board.pools.len(), MAX_EXPLORER_POOLS);
        assert_eq!(board.tokens.len(), MAX_EXPLORER_POOLS);
    }

    #[test]
    fn empty_body_is_an_empty_board() {
        assert_eq!(parse_explorer(&json!({})), ExplorerBoard::default());
        assert_eq!(parse_explorer(&json!(null)), ExplorerBoard::default());
    }
}
