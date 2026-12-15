use std::cell::RefCell;
use std::collections::HashMap;

use serde_json::Value;
use thepasar_core::{parse_explorer, ExplorerFeed, InsightReceipt};
use worker::{Date, Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

const CACHE_TTL_SECS: u64 = 60;
const CACHE_LIMIT: usize = 128;
const MAX_QUERY_CHARS: usize = 64;
const TRENDING_PATH: &str =
    "/onchain/networks/solana/trending_pools?page=1&include=base_token,quote_token,dex";

thread_local! {
    static EXPLORER_CACHE: RefCell<HashMap<String, (Value, u64)>> = RefCell::new(HashMap::new());
}

fn now_unix() -> u64 {
    Date::now().as_millis() / 1_000
}

fn cached(key: &str, now: u64) -> Option<Value> {
    EXPLORER_CACHE.with(|cache| {
        cache
            .borrow()
            .get(key)
            .filter(|(_, expires)| *expires > now)
            .map(|(value, _)| value.clone())
    })
}

fn remember(key: &str, value: &Value, now: u64) {
    EXPLORER_CACHE.with(|cache| {
        let mut cache = cache.borrow_mut();
        if cache.len() >= CACHE_LIMIT {
            cache.retain(|_, (_, expires)| *expires > now);
            if cache.len() >= CACHE_LIMIT {
                cache.clear();
            }
        }
        cache.insert(
            key.to_owned(),
            (value.clone(), now.saturating_add(CACHE_TTL_SECS)),
        );
    });
}

fn query_flag(request: &Request, name: &str) -> bool {
    request.url().is_ok_and(|url| {
        url.query_pairs()
            .any(|(key, value)| key == name && matches!(value.as_ref(), "1" | "true"))
    })
}

fn normalize_query(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    let count = trimmed.chars().count();
    if count == 0 || count > MAX_QUERY_CHARS || trimmed.chars().any(char::is_control) {
        return None;
    }
    Some(trimmed.to_owned())
}

fn encode_query(query: &str) -> String {
    url::form_urlencoded::byte_serialize(query.as_bytes()).collect()
}

/// Solana trending pools and the base tokens behind them.
pub async fn explorer_trending(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    let refresh = query_flag(&req, "refresh");
    serve_explorer(&ctx, "trending", TRENDING_PATH, refresh).await
}

/// Search Solana pools by token name, symbol, or mint address.
pub async fn explorer_search(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    let url = req.url()?;
    let raw = url
        .query_pairs()
        .find(|(key, _)| key == "q")
        .map(|(_, value)| value.into_owned())
        .unwrap_or_default();
    let Some(query) = normalize_query(&raw) else {
        return ApiError::unprocessable("q must be 1 to 64 characters").into_response();
    };
    let path = format!(
        "/onchain/search/pools?query={}&network=solana&include=base_token,quote_token,dex",
        encode_query(&query)
    );
    let key = format!("search:{}", query.to_lowercase());
    serve_explorer(&ctx, &key, &path, query_flag(&req, "refresh")).await
}

async fn serve_explorer(
    ctx: &RouteContext<()>,
    cache_key: &str,
    path: &str,
    refresh: bool,
) -> Result<Response> {
    let now = now_unix();
    if !refresh {
        if let Some(value) = cached(cache_key, now) {
            return ok(&value);
        }
    }

    let client = PriceClient::from_env(&ctx.env);
    let body = match client.fetch_json(path).await {
        Ok(body) => body,
        Err(err) => return ApiError::upstream(err.to_string()).into_response(),
    };
    let board = parse_explorer(&body);
    let feed = ExplorerFeed {
        tokens: board.tokens,
        pools: board.pools,
        receipt: InsightReceipt {
            endpoint: path.to_owned(),
            fetched_at: now,
        },
        fetched_at: now,
    };
    let value = serde_json::to_value(&feed)?;
    remember(cache_key, &value, now);
    ok(&value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn query_validation_trims_and_bounds_input() {
        assert_eq!(normalize_query("  bonk ").as_deref(), Some("bonk"));
        assert_eq!(normalize_query(""), None);
        assert_eq!(normalize_query("   "), None);
        assert_eq!(normalize_query("line\nbreak"), None);
        assert_eq!(
            normalize_query(&"a".repeat(MAX_QUERY_CHARS)),
            Some("a".repeat(MAX_QUERY_CHARS))
        );
        assert_eq!(normalize_query(&"a".repeat(MAX_QUERY_CHARS + 1)), None);
    }

    #[test]
    fn query_encoding_escapes_reserved_characters() {
        assert_eq!(encode_query("bonk"), "bonk");
        assert_eq!(encode_query("two strangers"), "two+strangers");
        assert_eq!(encode_query("a&b=c"), "a%26b%3Dc");
    }

    #[test]
    fn cache_drops_expired_entries_at_capacity() {
        EXPLORER_CACHE.with(|cache| cache.borrow_mut().clear());
        for index in 0..CACHE_LIMIT {
            remember(&format!("k{index}"), &Value::Null, 100);
        }
        // Every entry expires at 160; at now = 200 the cache is cleared and a
        // new key fits without growing past the limit.
        remember("fresh", &Value::Bool(true), 200);
        EXPLORER_CACHE.with(|cache| {
            let cache = cache.borrow();
            assert_eq!(cache.len(), 1);
            assert_eq!(cache.get("fresh").map(|(_, expires)| *expires), Some(260));
        });
        EXPLORER_CACHE.with(|cache| cache.borrow_mut().clear());
    }
}
