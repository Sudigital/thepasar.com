use std::cell::RefCell;
use std::cmp::Ordering;
use std::collections::{BTreeMap, HashMap};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use thepasar_core::{
    normalize_currency, normalize_subject, normalize_token_address, parse_ohlcv,
    parse_simple_price, parse_token_facts, parse_token_meta, MarketSnapshot, Subject, TokenFacts,
    TokenHistory, TokenMeta,
};
use worker::wasm_bindgen::JsValue;
use worker::{console_warn, Date, Delay, Env, Error, Fetch, Method, Request, RequestInit, Result};

const DEFAULT_BASE_URL: &str = "https://pro-api.coingecko.com/api/v3";
const MAX_ATTEMPTS: usize = 3;
const CACHE_TTL_SECS: u64 = 300;
const CACHE_LIMIT: usize = 256;

#[derive(Clone)]
struct CachedPool {
    pool: String,
    reserve: f64,
    created_at: Option<u64>,
    recent_buy_ratio: Option<f64>,
}

#[derive(Clone)]
struct PoolPick {
    pool: String,
    reserve: f64,
    created_at: Option<u64>,
    recent_buy_ratio: Option<f64>,
}

thread_local! {
    static POOL_CACHE: RefCell<HashMap<String, (CachedPool, u64)>> = RefCell::new(HashMap::new());
    static META_CACHE: RefCell<HashMap<String, (TokenMeta, u64)>> = RefCell::new(HashMap::new());
}

fn cached_pool(address: &str, now: u64) -> Option<CachedPool> {
    POOL_CACHE.with(|cache| {
        cache
            .borrow()
            .get(address)
            .filter(|(_, expires)| *expires > now)
            .map(|(value, _)| value.clone())
    })
}

fn remember_pool(address: &str, pick: &PoolPick, now: u64) {
    POOL_CACHE.with(|cache| {
        let mut cache = cache.borrow_mut();
        if cache.len() >= CACHE_LIMIT {
            cache.retain(|_, (_, expires)| *expires > now);
        }
        cache.insert(
            address.to_owned(),
            (
                CachedPool {
                    pool: pick.pool.clone(),
                    reserve: pick.reserve,
                    created_at: pick.created_at,
                    recent_buy_ratio: pick.recent_buy_ratio,
                },
                now.saturating_add(CACHE_TTL_SECS),
            ),
        );
    });
}

fn cached_meta(address: &str, now: u64) -> Option<TokenMeta> {
    META_CACHE.with(|cache| {
        cache
            .borrow()
            .get(address)
            .filter(|(_, expires)| *expires > now)
            .map(|(value, _)| value.clone())
    })
}

fn remember_meta(address: &str, meta: &TokenMeta, now: u64) {
    META_CACHE.with(|cache| {
        let mut cache = cache.borrow_mut();
        if cache.len() >= CACHE_LIMIT {
            cache.retain(|_, (_, expires)| *expires > now);
        }
        cache.insert(
            address.to_owned(),
            (meta.clone(), now.saturating_add(CACHE_TTL_SECS)),
        );
    });
}

pub struct PriceClient {
    base_url: String,
    api_key: Option<String>,
}

impl PriceClient {
    pub fn from_env(env: &Env) -> Self {
        let base_url = env
            .var("COINGECKO_BASE_URL")
            .map(|value| value.to_string())
            .unwrap_or_else(|_| DEFAULT_BASE_URL.to_owned());
        let api_key = env
            .secret("COINGECKO_API_KEY")
            .ok()
            .map(|value| value.to_string())
            .filter(|value| !value.is_empty());

        Self {
            base_url: base_url.trim_end_matches('/').to_owned(),
            api_key,
        }
    }

    pub async fn fetch_snapshot(&self, asset: &str, currency: &str) -> Result<MarketSnapshot> {
        match normalize_subject(asset).map_err(|err| Error::RustError(err.to_string()))? {
            Subject::SolanaToken(address) => {
                let facts = self.fetch_token_facts(&address).await?;
                let observed_at = facts.observed_at;
                MarketSnapshot::from_token_facts(facts, observed_at)
                    .map_err(|err| Error::RustError(err.to_string()))
            }
            Subject::Coin(asset) => {
                let currency = normalize_currency(currency)
                    .map_err(|err| Error::RustError(err.to_string()))?;
                let path = format!(
                    "/simple/price?ids={asset}&vs_currencies={currency}&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true&include_last_updated_at=true"
                );
                let body = self.fetch_json(&path).await?;
                parse_simple_price(&asset, &currency, &body)
                    .map_err(|err| Error::RustError(err.to_string()))
            }
        }
    }

    pub async fn fetch_token_facts(&self, address: &str) -> Result<TokenFacts> {
        let address =
            normalize_token_address(address).map_err(|err| Error::RustError(err.to_string()))?;
        let info = self
            .fetch_json(&format!("/onchain/networks/solana/tokens/{address}/info"))
            .await?;
        let pools = self
            .fetch_json(&format!(
                "/onchain/networks/solana/tokens/{address}/pools?page=1"
            ))
            .await
            .unwrap_or_else(|err| {
                console_warn!("pools unavailable for {address}: {err}");
                json!({ "data": [] })
            });
        let price = self
            .fetch_json(&format!(
                "/onchain/simple/networks/solana/token_price/{address}?include_24hr_price_change=true"
            ))
            .await
            .unwrap_or_else(|err| {
                console_warn!("price unavailable for {address}: {err}");
                json!({})
            });

        parse_token_facts(&address, &info, &pools, &price, now_unix())
            .map_err(|err| Error::RustError(err.to_string()))
    }

    /// Fetch the hourly/daily OHLCV of a token's deepest pool.
    pub async fn fetch_token_history(
        &self,
        address: &str,
        timeframe: &str,
        limit: u32,
    ) -> Result<TokenHistory> {
        let address =
            normalize_token_address(address).map_err(|err| Error::RustError(err.to_string()))?;
        let info_url = format!("/onchain/networks/solana/tokens/{address}/info");
        let pools_url = format!("/onchain/networks/solana/tokens/{address}/pools?page=1");
        let now = now_unix();
        let pick = match cached_pool(&address, now) {
            Some(value) => PoolPick {
                pool: value.pool,
                reserve: value.reserve,
                created_at: value.created_at,
                recent_buy_ratio: value.recent_buy_ratio,
            },
            None => {
                let pools = self.fetch_json(&pools_url).await?;
                let pick = best_pool(&pools)
                    .ok_or_else(|| Error::RustError(format!("no pools for {address}")))?;
                remember_pool(&address, &pick, now);
                pick
            }
        };
        let pool = pick.pool;
        let meta = match cached_meta(&address, now) {
            Some(meta) => meta,
            None => {
                let meta = match self.fetch_json(&info_url).await {
                    Ok(body) => parse_token_meta(&body),
                    Err(err) => {
                        console_warn!("token info unavailable for {address}: {err}");
                        TokenMeta::default()
                    }
                };
                remember_meta(&address, &meta, now);
                meta
            }
        };
        let body = self
            .fetch_json(&format!(
                "/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}?aggregate=1&limit={limit}&currency=usd&token=base"
            ))
            .await?;
        let mut history =
            parse_ohlcv(&address, &pool, &body).map_err(|err| Error::RustError(err.to_string()))?;
        history.reserve_usd = (pick.reserve > 0.0).then_some(pick.reserve);
        history.pool_age_hours = pick
            .created_at
            .map(|created| now.saturating_sub(created) as f64 / 3_600.0);
        history.recent_buy_ratio = pick.recent_buy_ratio;
        history.name = meta.name;
        history.symbol = meta.symbol;
        history.image = meta.image;
        Ok(history)
    }

    pub(crate) async fn fetch_json(&self, path: &str) -> Result<Value> {
        let url = format!("{}{path}", self.base_url);

        for attempt in 0..MAX_ATTEMPTS {
            let mut request = Request::new(&url, Method::Get)?;
            let headers = request.headers_mut()?;
            headers.set("accept", "application/json")?;
            if let Some(api_key) = &self.api_key {
                headers.set("x-cg-pro-api-key", api_key)?;
            }

            let mut response = Fetch::Request(request).send().await?;
            let status = response.status_code();

            if (200..300).contains(&status) {
                return response.json().await;
            }

            let body = response.text().await.unwrap_or_default();

            if (status == 429 || status >= 500) && attempt + 1 < MAX_ATTEMPTS {
                console_warn!(
                    "CoinGecko returned {status}; retrying ({}): {}",
                    attempt + 1,
                    truncate(&body, 160)
                );
                Delay::from(Duration::from_millis(250 * (attempt as u64 + 1))).await;
                continue;
            }

            return Err(Error::RustError(format!(
                "CoinGecko returned HTTP {status}: {}",
                truncate(&body, 240)
            )));
        }

        Err(Error::RustError("CoinGecko retries exhausted".to_owned()))
    }

    /// Build a recommended watchlist from JEV scores, CoinGecko Solana top
    /// markets, and an optional OpenAI ranking pass.
    pub async fn fetch_recommendations(&self, openai_key: Option<&str>) -> Result<Value> {
        let market_body = self
            .fetch_json(
                "/coins/markets?vs_currency=usd&category=solana-meme-coins&order=market_cap_desc&per_page=12&page=1&sparkline=false&price_change_percentage=24h",
            )
            .await
            .unwrap_or_else(|err| {
                console_warn!("recommend markets: {err}");
                json!([])
            });
        let markets: Vec<Value> = market_body
            .as_array()
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter(|row| {
                let symbol = row
                    .get("symbol")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_ascii_lowercase();
                !matches!(
                    symbol.as_str(),
                    "usdt" | "usdc" | "usds" | "wbtc" | "weth" | "usde"
                )
            })
            .take(8)
            .collect();

        let ids: Vec<String> = markets
            .iter()
            .filter_map(|row| row.get("id").and_then(Value::as_str).map(str::to_owned))
            .collect();
        let details = futures::future::join_all(ids.iter().map(|id| {
            let path = format!(
                "/coins/{id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false"
            );
            async move { self.fetch_json(&path).await }
        }))
        .await;

        let mut candidates: BTreeMap<String, Candidate> = BTreeMap::new();
        for (index, (market, detail)) in markets.iter().zip(details.iter()).enumerate() {
            let Ok(detail) = detail else {
                continue;
            };
            let Some(platform) = detail.pointer("/platforms/solana").and_then(Value::as_str) else {
                continue;
            };
            let Ok(address) = normalize_token_address(platform) else {
                continue;
            };
            let candidate = candidates
                .entry(address.clone())
                .or_insert_with(|| Candidate::new(address));
            candidate.symbol = json_text(market, "symbol").unwrap_or(candidate.symbol.clone());
            candidate.name = json_text(market, "name").unwrap_or(candidate.name.clone());
            candidate.image = json_text(market, "image").or(candidate.image.clone());
            candidate.price_usd = market.get("current_price").and_then(Value::as_f64);
            candidate.change_24h = market
                .get("price_change_percentage_24h")
                .and_then(Value::as_f64);
            candidate.market_cap = market.get("market_cap").and_then(Value::as_f64);
            candidate.cg_rank = Some(index + 1);
            candidate.add_source("coingecko");
        }

        let mut items: Vec<Candidate> = candidates.into_values().collect();
        for item in &mut items {
            item.reason = item.fallback_reason();
        }

        let ai_used = if let Some(key) = openai_key {
            match self.rank_with_ai(key, &items).await {
                Ok(ranked) => {
                    items = ranked;
                    true
                }
                Err(err) => {
                    console_warn!("AI ranking failed: {err}");
                    false
                }
            }
        } else {
            false
        };

        if !ai_used {
            items.sort_by(|left, right| {
                right
                    .market_cap
                    .unwrap_or(0.0)
                    .partial_cmp(&left.market_cap.unwrap_or(0.0))
                    .unwrap_or(Ordering::Equal)
            });
        }
        items.truncate(8);

        Ok(json!({
            "items": items,
            "sources": {
                "ai": ai_used,
                "coingecko": !markets.is_empty(),
            },
            "generatedAt": now_unix(),
        }))
    }

    /// Build a chat-style AI brief from the visible chart snapshot.
    /// Falls back to a deterministic local brief when OpenAI is absent or fails.
    pub async fn fetch_chart_brief(
        &self,
        openai_key: Option<&str>,
        snapshot: Value,
    ) -> Result<Value> {
        if let Some(key) = openai_key {
            if let Ok(brief) = self.brief_with_ai(key, &snapshot).await {
                return Ok(brief);
            }
        }
        Ok(local_chart_brief(&snapshot, now_unix()))
    }

    async fn brief_with_ai(&self, key: &str, snapshot: &Value) -> Result<Value> {
        let prompt = format!(
            "You are Pasar's chart analyst. Write a concise research chat from the snapshot only. \
             Do not use any digits in title or body. Do not mention prices, percentages, scores, counts, dates, timeframes, or forecast magnitudes; the server appends exact facts. Do not give financial advice or trade instructions. \
             Return JSON: {{\"messages\":[{{\"stance\":\"buy|watch|review|reduce-risk|no-action\",\
             \"tokenAddress\":\"<mint or null>\",\"title\":\"<max 80 chars>\",\"body\":\"<max 280 chars>\",\
             \"actions\":[{{\"kind\":\"add_rule|add_prediction|open_token\"}}]}}]}}. \
             At most 7 messages. Prefer one overall message then the most important tokens. \
             tokenAddress must be one of the snapshot addresses or null. Use only these action kinds. \
             Snapshot: {}",
            serde_json::to_string(snapshot)?
        );
        let body = json!({
            "model": "gpt-4o-mini",
            "temperature": 0.25,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": "You write short, evidence-based Solana research chat. You never invent metrics and never instruct trades."},
                {"role": "user", "content": prompt}
            ]
        });
        let auth = format!("Bearer {key}");
        let response = self
            .fetch_external_post(
                "https://api.openai.com/v1/chat/completions",
                &[("authorization", auth.as_str())],
                &body.to_string(),
            )
            .await?;
        let content = response
            .pointer("/choices/0/message/content")
            .and_then(Value::as_str)
            .ok_or_else(|| Error::RustError("OpenAI returned no content".to_owned()))?;
        let parsed: Value = serde_json::from_str(content)
            .map_err(|err| Error::RustError(format!("OpenAI JSON: {err}")))?;
        let messages = normalize_brief_messages(parsed.get("messages"), snapshot);
        if messages.is_empty() {
            return Err(Error::RustError(
                "OpenAI returned no usable messages".to_owned(),
            ));
        }
        if !brief_messages_have_no_digits(&messages) {
            return Err(Error::RustError(
                "OpenAI used a digit despite the qualitative-only instruction".to_owned(),
            ));
        }
        Ok(json!({
            "source": "ai",
            "generatedAt": now_unix(),
            "messages": messages,
        }))
    }

    async fn rank_with_ai(&self, key: &str, candidates: &[Candidate]) -> Result<Vec<Candidate>> {
        let input: Vec<Value> = candidates
            .iter()
            .map(|candidate| {
                json!({
                    "address": candidate.address,
                    "symbol": candidate.symbol,
                    "name": candidate.name,
                    "priceUsd": candidate.price_usd,
                    "change24h": candidate.change_24h,
                    "marketCap": candidate.market_cap,
                    "coingeckoRank": candidate.cg_rank,
                })
            })
            .collect();
        let prompt = format!(
            "Rank these Solana tokens for a research watchlist. Use only the provided data. \
             Prefer stronger CoinGecko market cap and top ranks, and explain why in one short sentence. \
             Return JSON: {{\"picks\":[{{\"address\":\"<mint>\",\"reason\":\"<max 140 chars>\"}}]}} in best-first order, at most 8 picks. \
             Every address must be one of the inputs. Do not invent numbers or facts. Candidates: {}",
            serde_json::to_string(&input)?
        );
        let body = json!({
            "model": "gpt-4o-mini",
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": "You rank Solana tokens for a research watchlist. You never invent metrics."},
                {"role": "user", "content": prompt}
            ]
        });
        let auth = format!("Bearer {key}");
        let response = self
            .fetch_external_post(
                "https://api.openai.com/v1/chat/completions",
                &[("authorization", auth.as_str())],
                &body.to_string(),
            )
            .await?;
        let content = response
            .pointer("/choices/0/message/content")
            .and_then(Value::as_str)
            .ok_or_else(|| Error::RustError("OpenAI returned no content".to_owned()))?;
        let parsed: Value = serde_json::from_str(content)
            .map_err(|err| Error::RustError(format!("OpenAI JSON: {err}")))?;
        let picks = parsed
            .get("picks")
            .and_then(Value::as_array)
            .ok_or_else(|| Error::RustError("OpenAI returned no picks".to_owned()))?;

        let mut ranked: Vec<Candidate> = Vec::new();
        for pick in picks {
            let Some(address) = pick.get("address").and_then(Value::as_str) else {
                continue;
            };
            let Some(mut candidate) = candidates
                .iter()
                .find(|candidate| candidate.address == address)
                .cloned()
            else {
                continue;
            };
            if ranked.iter().any(|item| item.address == candidate.address) {
                continue;
            }
            if let Some(reason) = pick.get("reason").and_then(Value::as_str) {
                let reason = reason.trim();
                if !reason.is_empty() {
                    candidate.reason = reason.chars().take(140).collect();
                }
            }
            candidate.add_source("ai");
            ranked.push(candidate);
            if ranked.len() >= 8 {
                break;
            }
        }
        if ranked.is_empty() {
            return Err(Error::RustError(
                "OpenAI returned no matching picks".to_owned(),
            ));
        }
        for candidate in candidates {
            if ranked.len() >= 8 {
                break;
            }
            if ranked.iter().any(|item| item.address == candidate.address) {
                continue;
            }
            ranked.push(candidate.clone());
        }
        Ok(ranked)
    }

    async fn fetch_external_post(
        &self,
        url: &str,
        headers: &[(&str, &str)],
        body: &str,
    ) -> Result<Value> {
        let mut init = RequestInit::new();
        init.with_method(Method::Post)
            .with_body(Some(JsValue::from_str(body)));
        let mut request = Request::new_with_init(url, &init)?;
        let request_headers = request.headers_mut()?;
        request_headers.set("accept", "application/json")?;
        request_headers.set("content-type", "application/json")?;
        for (key, value) in headers {
            request_headers.set(key, value)?;
        }
        let mut response = Fetch::Request(request).send().await?;
        if !(200..300).contains(&response.status_code()) {
            let status = response.status_code();
            let body = response.text().await.unwrap_or_default();
            return Err(Error::RustError(format!(
                "upstream HTTP {status}: {}",
                truncate(&body, 240)
            )));
        }
        response.json().await
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Candidate {
    address: String,
    symbol: String,
    name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    image: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    price_usd: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    change_24h: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    market_cap: Option<f64>,
    sources: Vec<String>,
    reason: String,
    #[serde(skip)]
    cg_rank: Option<usize>,
}

impl Candidate {
    fn new(address: String) -> Self {
        Self {
            address,
            symbol: String::new(),
            name: String::new(),
            image: None,
            price_usd: None,
            change_24h: None,
            market_cap: None,
            sources: Vec::new(),
            reason: String::new(),
            cg_rank: None,
        }
    }

    fn add_source(&mut self, source: &str) {
        if !self.sources.iter().any(|item| item == source) {
            self.sources.push(source.to_owned());
        }
    }

    fn fallback_reason(&self) -> String {
        let mut parts = Vec::new();
        if let Some(rank) = self.cg_rank {
            parts.push(format!("CoinGecko top #{rank}"));
        }
        if parts.is_empty() {
            "Fresh Solana signal".to_owned()
        } else {
            parts.join(" · ")
        }
    }
}

fn json_text(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(str::to_owned)
}

fn numeric(value: Option<&Value>) -> Option<f64> {
    match value {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(text)) => text.parse().ok(),
        _ => None,
    }
}

fn best_pool(pools: &Value) -> Option<PoolPick> {
    pools
        .get("data")?
        .as_array()?
        .iter()
        .filter_map(|pool| {
            let attributes = pool.get("attributes")?;
            let address = attributes.get("address")?.as_str()?;
            let reserve = numeric(attributes.get("reserve_in_usd")).unwrap_or(0.0);
            let h24 = attributes
                .get("transactions")
                .and_then(|value| value.get("h24"));
            let buys = h24
                .and_then(|value| value.get("buys"))
                .and_then(Value::as_u64);
            let sells = h24
                .and_then(|value| value.get("sells"))
                .and_then(Value::as_u64);
            let recent_buy_ratio = match (buys, sells) {
                (Some(buys), Some(sells)) if buys + sells > 0 => {
                    Some(buys as f64 / (buys + sells) as f64)
                }
                _ => None,
            };
            Some(PoolPick {
                pool: address.to_owned(),
                reserve,
                created_at: attributes
                    .get("pool_created_at")
                    .and_then(Value::as_str)
                    .and_then(thepasar_core::parse_iso8601),
                recent_buy_ratio,
            })
        })
        .max_by(|left, right| left.reserve.total_cmp(&right.reserve))
}

fn now_unix() -> u64 {
    Date::now().as_millis() / 1_000
}

fn truncate(text: &str, max_chars: usize) -> String {
    let mut truncated: String = text.chars().take(max_chars).collect();
    if text.chars().count() > max_chars {
        truncated.push('…');
    }
    truncated
}

fn brief_messages_have_no_digits(messages: &[Value]) -> bool {
    messages.iter().all(|message| {
        ["title", "body"].iter().all(|key| {
            message
                .get(*key)
                .and_then(Value::as_str)
                .map(|text| !text.chars().any(|character| character.is_ascii_digit()))
                .unwrap_or(true)
        })
    })
}

fn allowed_addresses(snapshot: &Value) -> Vec<String> {
    snapshot
        .get("tokens")
        .and_then(Value::as_array)
        .map(|tokens| {
            tokens
                .iter()
                .filter_map(|token| token.get("address").and_then(Value::as_str))
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default()
}

fn brief_text(value: Option<&Value>, max: usize) -> Option<String> {
    value
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(|text| text.chars().take(max).collect())
}

fn brief_number(value: Option<&Value>) -> Option<f64> {
    match value? {
        Value::Number(number) => number.as_f64(),
        Value::String(text) => text.parse().ok(),
        _ => None,
    }
}

fn brief_stance(value: Option<&Value>) -> &'static str {
    match value.and_then(Value::as_str) {
        Some("buy") => "buy",
        Some("watch") => "watch",
        Some("review") => "review",
        Some("reduce-risk") => "reduce-risk",
        _ => "no-action",
    }
}

fn brief_actions(value: Option<&Value>, address: Option<&str>) -> Vec<Value> {
    let mut actions = Vec::new();
    let Some(items) = value.and_then(Value::as_array) else {
        return actions;
    };
    for item in items {
        let Some(kind) = item.get("kind").and_then(Value::as_str) else {
            continue;
        };
        let label = match kind {
            "add_rule" => "Add rule",
            "add_prediction" => "Add prediction",
            "open_token" => "Open token",
            _ => continue,
        };
        if actions
            .iter()
            .any(|action| action.get("kind").and_then(Value::as_str) == Some(kind))
        {
            continue;
        }
        actions.push(json!({
            "kind": kind,
            "label": label,
            "address": address,
        }));
        if actions.len() >= 3 {
            break;
        }
    }
    actions
}

fn normalize_brief_messages(raw: Option<&Value>, snapshot: &Value) -> Vec<Value> {
    let addresses = allowed_addresses(snapshot);
    let Some(items) = raw.and_then(Value::as_array) else {
        return Vec::new();
    };
    let mut messages = Vec::new();
    for (index, item) in items.iter().take(7).enumerate() {
        let Some(title) = brief_text(item.get("title"), 80) else {
            continue;
        };
        let Some(body) = brief_text(item.get("body"), 280) else {
            continue;
        };
        let address = item
            .get("tokenAddress")
            .and_then(Value::as_str)
            .filter(|address| addresses.iter().any(|candidate| candidate == address))
            .map(str::to_owned);
        messages.push(json!({
            "id": format!("ai-{index}"),
            "role": "assistant",
            "stance": brief_stance(item.get("stance")),
            "tokenAddress": address,
            "title": title,
            "body": body,
            "actions": brief_actions(item.get("actions"), address.as_deref()),
        }));
    }
    messages
}

fn local_chart_brief(snapshot: &Value, now: u64) -> Value {
    let tokens = snapshot
        .get("tokens")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut messages = Vec::new();
    let movers: Vec<String> = tokens
        .iter()
        .take(6)
        .filter_map(|token| {
            let symbol = token
                .get("symbol")
                .and_then(Value::as_str)
                .filter(|value| !value.is_empty())
                .unwrap_or("Token");
            let change = brief_number(token.get("changePct"))?;
            Some(format!("{symbol} {:+.2}%", change))
        })
        .collect();
    messages.push(json!({
        "id": "local-overall",
        "role": "assistant",
        "stance": "review",
        "tokenAddress": null,
        "title": "Local chart summary",
        "body": if movers.is_empty() {
            "No visible token snapshot yet.".to_owned()
        } else {
            format!("Visible movers: {}. This is a local summary because the AI brief is unavailable.", movers.join(" · "))
        },
        "actions": [],
    }));
    for (index, token) in tokens.iter().take(6).enumerate() {
        let symbol = token
            .get("symbol")
            .and_then(Value::as_str)
            .filter(|value| !value.is_empty())
            .unwrap_or("Token");
        let address = token.get("address").and_then(Value::as_str);
        let change = brief_number(token.get("changePct"));
        let forecast = token.get("forecast");
        let expected = brief_number(forecast.and_then(|value| value.get("expectedMovePct")));
        let regime = brief_text(forecast.and_then(|value| value.get("regime")), 32)
            .unwrap_or_else(|| "ranging".to_owned());
        let strategy = token.get("strategy");
        let prediction = token.get("prediction");
        let prediction_status = prediction
            .and_then(|value| value.get("status"))
            .and_then(Value::as_str)
            .unwrap_or("none");
        let signal = token.get("signal");
        let signal_action = signal
            .and_then(|value| value.get("action"))
            .and_then(Value::as_str)
            .unwrap_or_default();
        let stance = match signal_action {
            "Buy" => "buy",
            "Avoid" => "reduce-risk",
            "Watch" => "review",
            _ if change.is_some_and(|value| value <= -2.0) || prediction_status == "Missed" => {
                "reduce-risk"
            }
            _ if strategy.is_some() || predicted_move(expected) => "watch",
            _ => "no-action",
        };
        let mut body = format!(
            "Price {} · chart {:+.2}% · forecast {} ({}).",
            brief_text(token.get("priceLabel"), 32).unwrap_or_else(|| "n/a".to_owned()),
            change.unwrap_or(0.0),
            expected.map_or_else(|| "n/a".to_owned(), |value| format!("{value:+.2}%")),
            regime,
        );
        if let Some(strategy) = strategy {
            if let Some(name) = brief_text(strategy.get("name"), 48) {
                body.push_str(&format!(" Strategy: {name}."));
            }
        }
        if prediction.is_some() {
            body.push_str(&format!(" Prediction: {prediction_status}."));
        }
        if let Some(score) = signal
            .and_then(|value| value.get("score"))
            .and_then(Value::as_u64)
        {
            body.push_str(&format!(" Signal {signal_action} {score}/100."));
        }
        let mut actions = vec![json!({
            "kind": "open_token",
            "label": "Open token",
            "address": address,
        })];
        if strategy.is_none() {
            actions.push(json!({
                "kind": "add_rule",
                "label": "Add rule",
                "address": address,
            }));
        }
        if prediction.is_none() {
            actions.push(json!({
                "kind": "add_prediction",
                "label": "Add prediction",
                "address": address,
            }));
        }
        messages.push(json!({
            "id": format!("local-{index}"),
            "role": "assistant",
            "stance": stance,
            "tokenAddress": address,
            "title": format!("{symbol} · {stance}"),
            "body": body,
            "actions": actions,
        }));
    }
    json!({
        "source": "local",
        "generatedAt": now,
        "messages": messages,
    })
}

fn predicted_move(expected: Option<f64>) -> bool {
    expected.is_some_and(|value| value.abs() >= 0.5)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_ai_messages_that_contain_digits() {
        let invented = json!([{
            "title": "WIF buy",
            "body": "Forecast implies a 17.8% increase."
        }]);
        assert!(!brief_messages_have_no_digits(invented.as_array().unwrap()));
        let supported = json!([{
            "title": "WIF buy",
            "body": "Momentum and forecast agree; the signal board carries the exact numbers."
        }]);
        assert!(brief_messages_have_no_digits(supported.as_array().unwrap()));
    }

    #[test]
    fn local_brief_uses_visible_tokens_and_safe_actions() {
        let snapshot = json!({
            "timeframe": "15m",
            "tokens": [{
                "address": "mint-a",
                "symbol": "BONK",
                "priceLabel": "$0.10",
                "changePct": -3.2,
                "strategy": null,
                "prediction": { "status": "Open" },
                "forecast": { "expectedMovePct": 0.8, "regime": "trending up" }
            }]
        });
        let brief = local_chart_brief(&snapshot, 0);
        assert_eq!(brief["source"], "local");
        let messages = brief["messages"].as_array().expect("messages");
        assert_eq!(messages.len(), 2);
        assert_eq!(messages[1]["tokenAddress"], "mint-a");
        assert_eq!(messages[1]["stance"], "reduce-risk");
        assert_eq!(messages[1]["actions"][0]["kind"], "open_token");
    }

    #[test]
    fn ai_brief_rejects_unknown_addresses_and_actions() {
        let snapshot = json!({ "tokens": [{ "address": "mint-a" }] });
        let raw = json!([{
            "stance": "trade-now",
            "tokenAddress": "mint-b",
            "title": "Bad",
            "body": "Do not use",
            "actions": [{ "kind": "execute_trade" }]
        }]);
        let messages = normalize_brief_messages(Some(&raw), &snapshot);
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0]["stance"], "no-action");
        assert!(messages[0]["tokenAddress"].is_null());
        assert_eq!(messages[0]["actions"].as_array().expect("actions").len(), 0);
    }

    #[test]
    fn picks_the_deepest_pool_and_keeps_its_reserve() {
        let pools = json!({
            "data": [
                { "attributes": { "address": "shallow", "reserve_in_usd": "1000" } },
                { "attributes": { "address": "deep", "reserve_in_usd": 50_000 } },
                { "attributes": { "address": "missing" } }
            ]
        });
        let pick = best_pool(&pools).expect("pick");
        assert_eq!(pick.pool, "deep");
        assert_eq!(pick.reserve, 50_000.0);
        assert_eq!(pick.recent_buy_ratio, None);
    }

    #[test]
    fn reads_pool_age_and_buy_pressure() {
        let pools = json!({
            "data": [{
                "attributes": {
                    "address": "deep",
                    "reserve_in_usd": "50000",
                    "pool_created_at": "2026-12-01T00:00:00Z",
                    "transactions": { "h24": { "buys": 60, "sells": 40 } }
                }
            }]
        });
        let pick = best_pool(&pools).expect("pick");
        assert_eq!(pick.created_at, Some(1_796_083_200));
        assert_eq!(pick.recent_buy_ratio, Some(0.6));
    }
}
