use std::borrow::Cow;
use std::cell::RefCell;
use std::collections::{BTreeMap, HashMap};

use serde_json::{json, Value};
use thepasar_core::{
    check, normalize_token_address, parse_global, parse_holders, parse_market, parse_movers,
    parse_news, parse_off_hours, parse_pools, parse_rwa_asset, parse_token, parse_token_facts,
    parse_traders, parse_trades, parse_trending, rwa_candidate_ids, InsightMarketContext,
    InsightReceipt, TokenInsight,
};
use worker::{Date, Error, Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

const CACHE_TTL_SECS: u64 = 60;
const CACHE_LIMIT: usize = 128;
const RWA_LIST_TTL_SECS: u64 = 24 * 60 * 60;
const MARKET_CONTEXT_TTL_SECS: u64 = 60;
const MAX_HOLDERS: usize = 10;
const MAX_POOLS: usize = 5;
const MAX_TRADERS: usize = 5;
const MAX_TRADES: usize = 10;
const MAX_NEWS: usize = 6;
const MAX_RWA_MARKETS: usize = 5;
const MAX_RWA_CANDIDATES: usize = 2;

thread_local! {
    static INSIGHT_CACHE: RefCell<HashMap<String, (Value, u64)>> = RefCell::new(HashMap::new());
    static RWA_LIST_CACHE: RefCell<Option<(Value, u64)>> = const { RefCell::new(None) };
    static MARKET_CONTEXT_CACHE: RefCell<Option<(InsightMarketContext, u64)>> =
        const { RefCell::new(None) };
}

fn now_unix() -> u64 {
    Date::now().as_millis() / 1_000
}

fn cached_insight(key: &str, now: u64) -> Option<Value> {
    INSIGHT_CACHE.with(|cache| {
        cache
            .borrow()
            .get(key)
            .filter(|(_, expires)| *expires > now)
            .map(|(value, _)| value.clone())
    })
}

fn remember_insight(key: &str, value: &Value, now: u64) {
    INSIGHT_CACHE.with(|cache| {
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

fn cached_rwa_list(now: u64) -> Option<Value> {
    RWA_LIST_CACHE.with(|cache| {
        cache
            .borrow()
            .as_ref()
            .filter(|(_, expires)| *expires > now)
            .map(|(value, _)| value.clone())
    })
}

fn remember_rwa_list(value: &Value, now: u64) {
    RWA_LIST_CACHE.with(|cache| {
        *cache.borrow_mut() = Some((value.clone(), now.saturating_add(RWA_LIST_TTL_SECS)));
    });
}

fn cached_market_context(now: u64) -> Option<(InsightMarketContext, u64)> {
    MARKET_CONTEXT_CACHE.with(|cache| {
        cache
            .borrow()
            .as_ref()
            .filter(|(_, fetched_at)| now < fetched_at.saturating_add(MARKET_CONTEXT_TTL_SECS))
            .cloned()
    })
}

fn remember_market_context(context: &InsightMarketContext, now: u64) {
    MARKET_CONTEXT_CACHE.with(|cache| {
        *cache.borrow_mut() = Some((context.clone(), now));
    });
}

struct WindowSpec {
    timeframe: &'static str,
    window: &'static str,
    seconds: u64,
}

fn window_spec(raw: Option<&str>) -> Option<WindowSpec> {
    match raw.unwrap_or("1h") {
        "1m" => Some(WindowSpec {
            timeframe: "1m",
            window: "m5",
            seconds: 5 * 3_600,
        }),
        "5m" => Some(WindowSpec {
            timeframe: "5m",
            window: "m15",
            seconds: 5 * 3_600,
        }),
        "15m" => Some(WindowSpec {
            timeframe: "15m",
            window: "m30",
            seconds: 5 * 3_600,
        }),
        "1h" => Some(WindowSpec {
            timeframe: "1h",
            window: "h1",
            seconds: 240 * 3_600,
        }),
        "1d" => Some(WindowSpec {
            timeframe: "1d",
            window: "h24",
            seconds: 180 * 24 * 3_600,
        }),
        _ => None,
    }
}

fn parse_insight_options<'a>(
    demo: bool,
    pairs: impl IntoIterator<Item = (Cow<'a, str>, Cow<'a, str>)>,
) -> (Option<String>, bool) {
    let mut raw_timeframe = None;
    let mut refresh = false;
    for (key, value) in pairs {
        match key.as_ref() {
            "timeframe" => raw_timeframe = Some(value.into_owned()),
            "refresh" => refresh = !demo && matches!(value.as_ref(), "1" | "true"),
            _ => {}
        }
    }
    (raw_timeframe, refresh)
}

fn headlines(body: &Value) -> Vec<thepasar_core::InsightNews> {
    parse_news(body).into_iter().take(MAX_NEWS).collect()
}

fn receipt(endpoint: impl Into<String>, fetched_at: u64) -> InsightReceipt {
    InsightReceipt {
        endpoint: endpoint.into(),
        fetched_at,
    }
}

/// Cache key for a dossier; the free profile is a different data source than
/// CoinGecko, so the two must not share a cached payload or its receipts.
fn insight_cache_key(receipt_host: Option<&str>, address: &str, timeframe: &str) -> String {
    match receipt_host {
        Some(host) => format!("{host}|{address}|{timeframe}"),
        None => format!("{address}|{timeframe}"),
    }
}

/// Rewrites a receipt endpoint for the active profile. Only the onchain paths
/// the free profile serves get the GeckoTerminal host (and lose the `/onchain`
/// prefix); CoinGecko-only paths such as `/global` or `/coins/...` stay as they
/// are, because GeckoTerminal does not answer them and the receipt must not
/// claim a URL that 404s.
fn host_prefixed_receipt(receipt_host: Option<&str>, endpoint: &str) -> String {
    let Some(host) = receipt_host else {
        return endpoint.to_owned();
    };
    endpoint
        .split(" + ")
        .map(|segment| match segment.strip_prefix("/onchain/") {
            Some(path) => format!("{host}/{path}"),
            None => segment.to_owned(),
        })
        .collect::<Vec<_>>()
        .join(" + ")
}

fn safety_receipt_endpoint(address: &str, free: bool) -> String {
    let holders = if free {
        "Solana RPC getTokenLargestAccounts + getTokenSupply".to_owned()
    } else {
        format!("/onchain/networks/solana/tokens/{address}/top_holders?holders=20")
    };
    format!(
        "/onchain/networks/solana/tokens/{address}/info + \
         /onchain/networks/solana/tokens/{address}/pools?page=1&include=dex + \
         /onchain/simple/networks/solana/token_price/{address}?include_24hr_price_change=true + \
         {holders}"
    )
}

/// Fetch one token's recipe-derived dossier: market, safety, holders, pools,
/// traders, trades, tokenized-stock identity, and headlines.
pub async fn insights(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    handle_insights(req, ctx, false).await
}

/// Public read-only insights for the demo watchlist.
pub async fn demo_insights(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    handle_insights(req, ctx, true).await
}

async fn handle_insights(req: Request, ctx: RouteContext<()>, demo: bool) -> Result<Response> {
    let url = req.url()?;
    let (raw_timeframe, refresh) = parse_insight_options(demo, url.query_pairs());

    let Some(spec) = window_spec(raw_timeframe.as_deref()) else {
        return ApiError::unprocessable("timeframe must be 1m, 5m, 15m, 1h, or 1d").into_response();
    };

    let raw_address = ctx.param("address").cloned().unwrap_or_default();
    let address = match normalize_token_address(&raw_address) {
        Ok(address) => address,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };
    if demo && !super::is_demo_address(&address) {
        return ApiError::unprocessable("demo insights only supports the demo watchlist")
            .into_response();
    }

    let now = now_unix();
    let client = PriceClient::from_env(&ctx.env);
    let receipt_host = client.receipt_host().map(str::to_owned);
    let cache_key = insight_cache_key(receipt_host.as_deref(), &address, spec.timeframe);
    if !refresh {
        if let Some(value) = cached_insight(&cache_key, now) {
            return ok(&value);
        }
    }

    let info_path = format!("/onchain/networks/solana/tokens/{address}/info");
    let pools_path = format!("/onchain/networks/solana/tokens/{address}/pools?page=1&include=dex");
    let holders_path = format!("/onchain/networks/solana/tokens/{address}/top_holders?holders=20");
    let traders_path = format!(
        "/onchain/networks/solana/tokens/{address}/top_traders?traders=20&sort=realized_pnl_usd_desc"
    );
    let trades_path = format!("/onchain/networks/solana/tokens/{address}/trades?per_page=50");

    let free = client.is_free();
    let (info_result, pools_result, price_result, holders_result, traders_result, trades_result) = futures::join!(
        client.fetch_json(&info_path),
        client.fetch_json(&pools_path),
        client.fetch_token_price_body(&address),
        async {
            if free {
                client.fetch_top_holders_rpc(&address).await
            } else {
                client.fetch_json(&holders_path).await
            }
        },
        async {
            if free {
                Err(Error::RustError(
                    "top traders are not available on the free data profile".to_owned(),
                ))
            } else {
                client.fetch_json(&traders_path).await
            }
        },
        async {
            if free {
                Err(Error::RustError(
                    "live trades are not available on the free data profile".to_owned(),
                ))
            } else {
                client.fetch_json(&trades_path).await
            }
        },
    );

    let info = match info_result {
        Ok(body) => body,
        Err(err) => return ApiError::upstream(err.to_string()).into_response(),
    };
    let pools_ok = pools_result.is_ok();
    let pools_error = pools_result.as_ref().err().map(|err| err.to_string());
    let price_error = price_result.as_ref().err().map(|err| err.to_string());
    let pools_body = pools_result.unwrap_or_else(|_| json!({ "data": [] }));
    let price_body = price_result.unwrap_or_else(|_| json!({}));

    let mut facts = match parse_token_facts(
        &address,
        &info,
        &pools_body,
        &price_body,
        holders_result.as_ref().ok(),
        now,
    ) {
        Ok(facts) => facts,
        Err(err) => return ApiError::upstream(err.to_string()).into_response(),
    };
    if !pools_ok {
        facts.liquidity_usd = None;
    }

    let token = parse_token(&address, &info);
    let safety = check(facts.clone());
    let mut errors = BTreeMap::new();
    let mut receipts = BTreeMap::new();

    receipts.insert(
        "market".to_owned(),
        receipt(
            format!(
                "/onchain/networks/solana/tokens/{address}/info + /onchain/simple/networks/solana/token_price/{address}"
            ),
            now,
        ),
    );
    receipts.insert(
        "safety".to_owned(),
        receipt(safety_receipt_endpoint(&address, free), now),
    );
    if let Some(err) = pools_error {
        errors.insert("pools".to_owned(), err);
    }
    if let Some(err) = price_error {
        errors.insert("market".to_owned(), err);
    }

    let coin_id = token
        .as_ref()
        .and_then(|token| token.coingecko_coin_id.clone());
    let coin_body = match &coin_id {
        Some(id) => {
            match client
                .fetch_json(&format!(
                    "/coins/{id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false"
                ))
                .await
            {
                Ok(body) => Some(body),
                Err(err) => {
                    errors.insert("market".to_owned(), err.to_string());
                    None
                }
            }
        }
        None => None,
    };
    let market = parse_market(&facts, coin_body.as_ref());

    let holders = {
        let mut holders = parse_holders(&info, holders_result.as_ref().ok());
        holders.top.truncate(MAX_HOLDERS);
        if let Err(err) = &holders_result {
            errors.insert("holders".to_owned(), err.to_string());
        }
        if holders_result.is_ok() {
            let endpoint = if free {
                "Solana RPC getTokenLargestAccounts + getTokenSupply".to_owned()
            } else {
                format!("/onchain/networks/solana/tokens/{address}/top_holders?holders=20")
            };
            receipts.insert("holders".to_owned(), receipt(endpoint, now));
        }
        holders
    };

    let mut pools = parse_pools(&pools_body, spec.window);
    pools.truncate(MAX_POOLS);
    receipts.insert(
        "pools".to_owned(),
        receipt(
            format!("/onchain/networks/solana/tokens/{address}/pools?page=1&include=dex"),
            now,
        ),
    );

    let traders = {
        let mut traders = match &traders_result {
            Ok(body) => parse_traders(body),
            Err(err) => {
                errors.insert("traders".to_owned(), err.to_string());
                Vec::new()
            }
        };
        traders.truncate(MAX_TRADERS);
        if traders_result.is_ok() {
            receipts.insert(
                "traders".to_owned(),
                receipt(
                    format!(
                        "/onchain/networks/solana/tokens/{address}/top_traders?traders=20&sort=realized_pnl_usd_desc"
                    ),
                    now,
                ),
            );
        }
        traders
    };

    let trades = {
        let mut trades = match &trades_result {
            Ok(body) => parse_trades(body, &address, now.saturating_sub(spec.seconds)),
            Err(err) => {
                errors.insert("trades".to_owned(), err.to_string());
                Vec::new()
            }
        };
        trades.truncate(MAX_TRADES);
        if trades_result.is_ok() {
            receipts.insert(
                "trades".to_owned(),
                receipt(
                    format!("/onchain/networks/solana/tokens/{address}/trades?per_page=50"),
                    now,
                ),
            );
        }
        trades
    };

    let news = match &coin_id {
        Some(id) => match client
            .fetch_json(&format!("/news?coin_id={id}&per_page=20"))
            .await
        {
            Ok(body) => {
                let news = headlines(&body);
                receipts.insert(
                    "news".to_owned(),
                    receipt(format!("/news?coin_id={id}&per_page=20"), now),
                );
                news
            }
            Err(err) => {
                errors.insert("news".to_owned(), err.to_string());
                Vec::new()
            }
        },
        None => Vec::new(),
    };

    let market_context = if free {
        errors.insert(
            "market_context".to_owned(),
            "Market context is not available on the free data profile.".to_owned(),
        );
        None
    } else {
        match cached_market_context(now) {
            Some((context, fetched_at)) => {
                receipts.insert(
                    "market_context".to_owned(),
                    receipt(
                        "/global + /coins/top_gainers_losers + /search/trending",
                        fetched_at,
                    ),
                );
                Some(context)
            }
            None => {
                let (global, movers, trending) = futures::join!(
                    client.fetch_json("/global"),
                    client.fetch_json(
                        "/coins/top_gainers_losers?vs_currency=usd&duration=24h&top_coins=1000"
                    ),
                    client.fetch_json("/search/trending"),
                );
                let mut context = InsightMarketContext::default();
                if let Ok(body) = global {
                    context.global = parse_global(&body);
                }
                if let Ok(body) = movers {
                    let (gainers, losers) = parse_movers(&body);
                    context.gainers = gainers;
                    context.losers = losers;
                }
                if let Ok(body) = trending {
                    context.trending = parse_trending(&body);
                }
                if context.global.is_some()
                    || !context.gainers.is_empty()
                    || !context.losers.is_empty()
                    || !context.trending.is_empty()
                {
                    remember_market_context(&context, now);
                    receipts.insert(
                        "market_context".to_owned(),
                        receipt(
                            "/global + /coins/top_gainers_losers + /search/trending",
                            now,
                        ),
                    );
                    Some(context)
                } else {
                    errors.insert(
                        "market_context".to_owned(),
                        "Market context is unavailable.".to_owned(),
                    );
                    None
                }
            }
        }
    };

    let rwa = if free {
        errors.insert(
            "rwa".to_owned(),
            "Tokenized-stock data is not available on the free data profile.".to_owned(),
        );
        None
    } else {
        match &token {
            Some(token) => {
                let symbol = token.symbol.as_deref().unwrap_or_default();
                let name = token.name.as_deref().unwrap_or_default();
                fetch_rwa(
                    &client,
                    &address,
                    symbol,
                    name,
                    token.coingecko_coin_id.as_deref(),
                    &mut errors,
                    &mut receipts,
                )
                .await
            }
            None => None,
        }
    };

    let payload = TokenInsight {
        address,
        timeframe: spec.timeframe.to_owned(),
        window: spec.window.to_owned(),
        token,
        market: Some(market),
        safety: Some(safety),
        holders: Some(holders),
        pools,
        traders,
        trades,
        rwa,
        news,
        market_context,
        errors,
        receipts,
        fetched_at: now,
    };

    let mut payload = payload;
    if let Some(host) = receipt_host.as_deref() {
        for entry in payload.receipts.values_mut() {
            entry.endpoint = host_prefixed_receipt(Some(host), &entry.endpoint);
        }
    }
    let value = serde_json::to_value(&payload)?;
    remember_insight(&cache_key, &value, now);
    ok(&value)
}

async fn fetch_rwa(
    client: &PriceClient,
    address: &str,
    symbol: &str,
    name: &str,
    coin_id: Option<&str>,
    errors: &mut BTreeMap<String, String>,
    receipts: &mut BTreeMap<String, InsightReceipt>,
) -> Option<thepasar_core::InsightRwa> {
    let now = now_unix();
    let list = match cached_rwa_list(now) {
        Some(list) => list,
        None => match client.fetch_json("/rwas/list?per_page=250").await {
            Ok(list) => {
                remember_rwa_list(&list, now);
                list
            }
            Err(err) => {
                errors.insert("rwa".to_owned(), err.to_string());
                return None;
            }
        },
    };

    let candidates = rwa_candidate_ids(&list, symbol, name);
    if candidates.is_empty() {
        return None;
    }

    let mut last_error = None;
    for candidate in candidates.iter().take(MAX_RWA_CANDIDATES) {
        let asset = match client
            .fetch_json(&format!(
                "/rwas/{candidate}?tokens=true&tokenized_market_data=true"
            ))
            .await
        {
            Ok(asset) => asset,
            Err(err) => {
                last_error = Some(err);
                continue;
            }
        };
        let Some(parsed) = parse_rwa_asset(&asset, None) else {
            continue;
        };
        if !parsed
            .tokens
            .iter()
            .any(|token| token.solana_address.as_deref() == Some(address))
        {
            continue;
        }

        let tickers = match client
            .fetch_json(&format!("/rwas/{candidate}/tickers?order=volume_desc"))
            .await
        {
            Ok(tickers) => Some(tickers),
            Err(err) => {
                errors.insert("rwa".to_owned(), err.to_string());
                None
            }
        };
        let mut rwa = parse_rwa_asset(&asset, tickers.as_ref())?;
        if let Some(id) = coin_id {
            match client
                .fetch_json(&format!("/coins/{id}/market_chart?vs_currency=usd&days=30"))
                .await
            {
                Ok(chart) => rwa.off_hours = parse_off_hours(&chart),
                Err(err) => {
                    errors.insert("rwa".to_owned(), err.to_string());
                }
            }
        }
        rwa.markets.truncate(MAX_RWA_MARKETS);

        let mut endpoint =
            format!("/rwas/list + /rwas/{candidate}?tokens=true&tokenized_market_data=true");
        if tickers.is_some() {
            endpoint.push_str(&format!(" + /rwas/{candidate}/tickers?order=volume_desc"));
        }
        if let Some(id) = coin_id {
            endpoint.push_str(&format!(
                " + /coins/{id}/market_chart?vs_currency=usd&days=30"
            ));
        }
        receipts.insert("rwa".to_owned(), receipt(endpoint, now));
        return Some(rwa);
    }

    if let Some(err) = last_error {
        errors.insert("rwa".to_owned(), err.to_string());
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn free_receipts_are_prefixed_only_for_paths_the_profile_serves() {
        let host = Some("https://api.geckoterminal.com/api/v2");
        // Paths the free profile actually fetches get the host and lose /onchain.
        assert_eq!(
            host_prefixed_receipt(host, "/onchain/networks/solana/tokens/x/info"),
            "https://api.geckoterminal.com/api/v2/networks/solana/tokens/x/info"
        );
        assert_eq!(
            host_prefixed_receipt(host, "/onchain/simple/networks/solana/token_price/x"),
            "https://api.geckoterminal.com/api/v2/simple/networks/solana/token_price/x"
        );
        // CoinGecko-only receipts must not claim a GeckoTerminal URL that 404s.
        assert_eq!(
            host_prefixed_receipt(
                host,
                "/global + /coins/top_gainers_losers + /search/trending"
            ),
            "/global + /coins/top_gainers_losers + /search/trending"
        );
        assert_eq!(
            host_prefixed_receipt(host, "/news?coin_id=x&per_page=20"),
            "/news?coin_id=x&per_page=20"
        );
        assert_eq!(
            host_prefixed_receipt(host, "/rwas/list + /rwas/x?tokens=true"),
            "/rwas/list + /rwas/x?tokens=true"
        );
    }

    #[test]
    fn cache_key_separates_profiles_and_receipts_name_the_free_host() {
        assert_eq!(insight_cache_key(None, "mint", "1h"), "mint|1h");
        assert_eq!(
            insight_cache_key(Some("https://api.geckoterminal.com/api/v2"), "mint", "1h"),
            "https://api.geckoterminal.com/api/v2|mint|1h"
        );
        assert_eq!(
            host_prefixed_receipt(None, "/onchain/networks/x"),
            "/onchain/networks/x"
        );
        assert_eq!(
            host_prefixed_receipt(
                Some("https://api.geckoterminal.com/api/v2"),
                "/onchain/networks/x"
            ),
            "https://api.geckoterminal.com/api/v2/networks/x"
        );
        assert_eq!(
            host_prefixed_receipt(
                Some("https://api.geckoterminal.com/api/v2"),
                "/onchain/simple/networks/x"
            ),
            "https://api.geckoterminal.com/api/v2/simple/networks/x"
        );
    }

    #[test]
    fn demo_requests_cannot_bypass_the_insight_cache() {
        let pairs = vec![
            (Cow::Borrowed("timeframe"), Cow::Borrowed("1h")),
            (Cow::Borrowed("refresh"), Cow::Borrowed("1")),
        ];
        assert_eq!(
            parse_insight_options(true, pairs.clone()).0.as_deref(),
            Some("1h")
        );
        assert!(!parse_insight_options(true, pairs.clone()).1);
        assert!(parse_insight_options(false, pairs).1);
    }

    #[test]
    fn safety_receipt_lists_every_token_fact_source() {
        let endpoint = safety_receipt_endpoint("mint", false);
        assert!(endpoint.contains("/tokens/mint/info"));
        assert!(endpoint.contains("/tokens/mint/pools"));
        assert!(endpoint.contains("/token_price/mint"));
        assert!(endpoint.contains("/tokens/mint/top_holders"));
    }

    #[test]
    fn free_safety_receipt_names_the_rpc_and_prefixes_every_segment() {
        let host = Some("https://api.geckoterminal.com/api/v2");
        let receipt = host_prefixed_receipt(host, &safety_receipt_endpoint("mint", true));
        assert!(receipt
            .contains("https://api.geckoterminal.com/api/v2/networks/solana/tokens/mint/info"));
        assert!(receipt
            .contains("https://api.geckoterminal.com/api/v2/networks/solana/tokens/mint/pools"));
        assert!(receipt.contains(
            "https://api.geckoterminal.com/api/v2/simple/networks/solana/token_price/mint"
        ));
        assert!(receipt.contains("Solana RPC getTokenLargestAccounts + getTokenSupply"));
        assert!(!receipt.contains("/onchain/"));
        assert!(!receipt.contains("top_holders"));
    }

    #[test]
    fn headlines_are_not_filtered_by_the_chart_window() {
        let body = json!({
            "data": [{
                "title": "Old but relevant",
                "url": "https://news.test/old",
                "posted_at": "2026-12-10T00:00:00Z"
            }]
        });
        let news = headlines(&body);
        assert_eq!(news.len(), 1);
        assert_eq!(news[0].title, "Old but relevant");
    }
}
