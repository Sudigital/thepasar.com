use std::cell::RefCell;
use std::cmp::Ordering;
use std::collections::{BTreeMap, HashMap};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use thepasar_core::{
    normalize_currency, normalize_subject, normalize_token_address, parse_ohlcv,
    parse_simple_price, parse_token_facts, parse_token_meta, parse_token_quote, MarketSnapshot,
    Subject, TokenFacts, TokenHistory, TokenMeta, TokenQuote,
};
use worker::wasm_bindgen::JsValue;
use worker::{console_warn, Date, Delay, Env, Error, Fetch, Method, Request, RequestInit, Result};

const DEFAULT_BASE_URL: &str = "https://pro-api.coingecko.com/api/v3";
const FREE_BASE_URL: &str = "https://api.geckoterminal.com/api/v2";
const DEFAULT_SOLANA_RPC_URL: &str = "https://api.mainnet-beta.solana.com";
const MAX_ATTEMPTS: usize = 3;
const CACHE_TTL_SECS: u64 = 300;
const CACHE_LIMIT: usize = 256;
const QUOTE_TTL_SECS: u64 = 60;
const HISTORY_TTL_SECS: u64 = 60;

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

struct BoundedCache<T> {
    entries: HashMap<String, (T, u64)>,
}

impl<T> Default for BoundedCache<T> {
    fn default() -> Self {
        Self {
            entries: HashMap::new(),
        }
    }
}

impl<T: Clone> BoundedCache<T> {
    fn get(&self, key: &str, now: u64) -> Option<T> {
        self.entries
            .get(key)
            .filter(|(_, expires)| *expires > now)
            .map(|(value, _)| value.clone())
    }

    fn insert(&mut self, key: String, value: T, expires_at: u64, now: u64) {
        if self.entries.len() >= CACHE_LIMIT {
            self.entries.retain(|_, (_, expires)| *expires > now);
            if self.entries.len() >= CACHE_LIMIT {
                self.entries.clear();
            }
        }
        self.entries.insert(key, (value, expires_at));
    }

    #[cfg(test)]
    fn clear(&mut self) {
        self.entries.clear();
    }

    #[cfg(test)]
    fn len(&self) -> usize {
        self.entries.len()
    }
}

thread_local! {
    static POOL_CACHE: RefCell<BoundedCache<CachedPool>> = RefCell::new(BoundedCache::default());
    static META_CACHE: RefCell<BoundedCache<TokenMeta>> = RefCell::new(BoundedCache::default());
    static QUOTE_CACHE: RefCell<BoundedCache<Value>> = RefCell::new(BoundedCache::default());
    static HISTORY_CACHE: RefCell<BoundedCache<TokenHistory>> =
        RefCell::new(BoundedCache::default());
}

fn cached_history(key: &str, now: u64) -> Option<TokenHistory> {
    HISTORY_CACHE.with(|cache| cache.borrow().get(key, now))
}

fn remember_history(key: &str, history: &TokenHistory, now: u64) {
    HISTORY_CACHE.with(|cache| {
        cache.borrow_mut().insert(
            key.to_owned(),
            history.clone(),
            now.saturating_add(HISTORY_TTL_SECS),
            now,
        );
    });
}

fn cached_pool(address: &str, now: u64) -> Option<CachedPool> {
    POOL_CACHE.with(|cache| cache.borrow().get(address, now))
}

fn remember_pool(address: &str, pick: &PoolPick, now: u64) {
    POOL_CACHE.with(|cache| {
        cache.borrow_mut().insert(
            address.to_owned(),
            CachedPool {
                pool: pick.pool.clone(),
                reserve: pick.reserve,
                created_at: pick.created_at,
                recent_buy_ratio: pick.recent_buy_ratio,
            },
            now.saturating_add(CACHE_TTL_SECS),
            now,
        );
    });
}

fn cached_meta(address: &str, now: u64) -> Option<TokenMeta> {
    META_CACHE.with(|cache| cache.borrow().get(address, now))
}

fn cached_quote(address: &str, now: u64) -> Option<Value> {
    QUOTE_CACHE.with(|cache| cache.borrow().get(address, now))
}

fn remember_quote(address: &str, value: &Value, now: u64) {
    QUOTE_CACHE.with(|cache| {
        cache.borrow_mut().insert(
            address.to_owned(),
            value.clone(),
            now.saturating_add(QUOTE_TTL_SECS),
            now,
        );
    });
}

fn remember_meta(address: &str, meta: &TokenMeta, now: u64) {
    META_CACHE.with(|cache| {
        cache.borrow_mut().insert(
            address.to_owned(),
            meta.clone(),
            now.saturating_add(CACHE_TTL_SECS),
            now,
        );
    });
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Profile {
    CoinGecko,
    Free,
}

pub struct PriceClient {
    base_url: String,
    api_key: Option<String>,
    profile: Profile,
    rpc_url: Option<String>,
}

impl PriceClient {
    pub fn from_env(env: &Env) -> Self {
        let data_source = env
            .var("THEPASAR_DATA_SOURCE")
            .map(|value| value.to_string())
            .ok();
        let base_url = env
            .var("COINGECKO_BASE_URL")
            .map(|value| value.to_string())
            .ok();
        let api_key = env
            .secret("COINGECKO_API_KEY")
            .ok()
            .map(|value| value.to_string())
            .filter(|value| !value.is_empty());
        let rpc_url = env
            .secret("SOLANA_RPC_URL")
            .ok()
            .map(|value| value.to_string())
            .filter(|value| !value.is_empty());

        Self::from_settings(
            data_source.as_deref(),
            base_url.as_deref(),
            api_key.as_deref(),
            rpc_url.as_deref(),
        )
    }

    pub fn from_settings(
        data_source: Option<&str>,
        base_url: Option<&str>,
        api_key: Option<&str>,
        rpc_url: Option<&str>,
    ) -> Self {
        let profile = match data_source
            .map(str::trim)
            .map(str::to_ascii_lowercase)
            .as_deref()
        {
            Some("free") => Profile::Free,
            _ => Profile::CoinGecko,
        };
        let base_url = match profile {
            // The free profile never reuses the CoinGecko host var: a
            // deployment that keeps COINGECKO_BASE_URL pointed at the paid
            // API must not send keyless requests there.
            Profile::Free => base_url
                .filter(|url| !url.trim_start().starts_with(DEFAULT_BASE_URL))
                .map(str::to_owned)
                .unwrap_or_else(|| FREE_BASE_URL.to_owned()),
            Profile::CoinGecko => base_url
                .map(str::to_owned)
                .unwrap_or_else(|| DEFAULT_BASE_URL.to_owned()),
        };
        let api_key = match profile {
            Profile::Free => None,
            Profile::CoinGecko => api_key.filter(|value| !value.is_empty()).map(str::to_owned),
        };

        let rpc_url = match profile {
            Profile::Free => Some(
                rpc_url
                    .map(str::to_owned)
                    .unwrap_or_else(|| DEFAULT_SOLANA_RPC_URL.to_owned()),
            ),
            Profile::CoinGecko => rpc_url.map(str::to_owned),
        };

        Self {
            base_url: base_url.trim_end_matches('/').to_owned(),
            api_key,
            profile,
            rpc_url,
        }
    }

    /// Receipt host for the active profile: `None` on CoinGecko keeps the
    /// existing relative CoinGecko paths; the free profile names the host that
    /// actually answered.
    pub fn receipt_host(&self) -> Option<&str> {
        match self.profile {
            Profile::CoinGecko => None,
            Profile::Free => Some(self.base_url.as_str()),
        }
    }

    pub fn is_free(&self) -> bool {
        self.profile == Profile::Free
    }

    /// Top holders for the free profile (RPC); CoinGecko callers keep their own
    /// `/top_holders` fetch.
    pub(crate) async fn fetch_top_holders_rpc(&self, address: &str) -> Result<Value> {
        self.fetch_top_holders_free(address).await
    }

    /// Rewrites a CoinGecko onchain path for the active profile. GeckoTerminal
    /// serves the same resources without the `/onchain` prefix.
    fn endpoint(&self, path: &str) -> String {
        match self.profile {
            Profile::CoinGecko => path.to_owned(),
            Profile::Free => path
                .strip_prefix("/onchain/networks")
                .map(|rest| format!("/networks{rest}"))
                .or_else(|| {
                    path.strip_prefix("/onchain/simple")
                        .map(|rest| format!("/simple{rest}"))
                })
                .unwrap_or_else(|| path.to_owned()),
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
                if self.profile == Profile::Free {
                    return Err(Error::RustError(format!(
                        "asset `{asset}` is not a Solana token; the free data profile only serves Solana addresses"
                    )));
                }
                let body = self.fetch_json(&path).await?;
                parse_simple_price(&asset, &currency, &body)
                    .map_err(|err| Error::RustError(err.to_string()))
            }
        }
    }

    pub(crate) async fn fetch_token_price_body(&self, address: &str) -> Result<Value> {
        let address =
            normalize_token_address(address).map_err(|err| Error::RustError(err.to_string()))?;
        let now = now_unix();
        if let Some(body) = cached_quote(&address, now) {
            return Ok(body);
        }
        let body = self
            .fetch_json(&format!(
                "/onchain/simple/networks/solana/token_price/{address}?include_24hr_price_change=true"
            ))
            .await?;
        remember_quote(&address, &body, now);
        Ok(body)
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
            .fetch_token_price_body(&address)
            .await
            .unwrap_or_else(|err| {
                console_warn!("price unavailable for {address}: {err}");
                json!({})
            });
        let top_holders = match self.profile {
            Profile::Free => match self.fetch_top_holders_free(&address).await {
                Ok(body) => Some(body),
                Err(err) => {
                    console_warn!("RPC top holders unavailable for {address}: {err}");
                    None
                }
            },
            Profile::CoinGecko => match self
                .fetch_json(&format!(
                    "/onchain/networks/solana/tokens/{address}/top_holders?holders=20"
                ))
                .await
            {
                Ok(body) => Some(body),
                Err(err) => {
                    console_warn!("top holders unavailable for {address}: {err}");
                    None
                }
            },
        };

        parse_token_facts(
            &address,
            &info,
            &pools,
            &price,
            top_holders.as_ref(),
            now_unix(),
        )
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
        let cache_key = format!("{address}|{timeframe}|{limit}");
        if let Some(history) = cached_history(&cache_key, now) {
            return Ok(history);
        }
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
        let quote = match self.fetch_token_price_body(&address).await {
            Ok(body) => parse_token_quote(&address, &body),
            Err(err) => {
                console_warn!("price unavailable for {address}: {err}");
                TokenQuote::default()
            }
        };
        history.price_usd = quote.price_usd;
        history.change_24h = quote.change_24h;
        history.reserve_usd = (pick.reserve > 0.0).then_some(pick.reserve);
        history.pool_age_hours = pick
            .created_at
            .map(|created| now.saturating_sub(created) as f64 / 3_600.0);
        history.recent_buy_ratio = pick.recent_buy_ratio;
        history.name = meta.name;
        history.symbol = meta.symbol;
        history.image = meta.image;
        remember_history(&cache_key, &history, now);
        Ok(history)
    }

    pub(crate) async fn fetch_json(&self, path: &str) -> Result<Value> {
        let url = format!("{}{}", self.base_url, self.endpoint(path));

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

            if is_transient_status(status) && attempt + 1 < MAX_ATTEMPTS {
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

    /// POST one Solana JSON-RPC call and return the parsed JSON response.
    /// 429 and 5xx retry with the same backoff as the CoinGecko client; the
    /// public RPC rate-limits shared traffic.
    async fn rpc_call(&self, method: &str, params: Value) -> Result<Value> {
        let url = self
            .rpc_url
            .clone()
            .ok_or_else(|| Error::RustError("SOLANA_RPC_URL is not configured".to_owned()))?;
        let body = json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params });

        for attempt in 0..MAX_ATTEMPTS {
            let mut init = RequestInit::new();
            init.with_method(Method::Post);
            init.with_body(Some(JsValue::from_str(&body.to_string())));
            let mut request = Request::new_with_init(&url, &init)?;
            request
                .headers_mut()?
                .set("content-type", "application/json")?;

            let mut response = Fetch::Request(request).send().await?;
            let status = response.status_code();
            if (200..300).contains(&status) {
                return response.json().await;
            }

            let text = response.text().await.unwrap_or_default();
            if is_transient_status(status) && attempt + 1 < MAX_ATTEMPTS {
                console_warn!(
                    "Solana RPC returned {status}; retrying ({}): {}",
                    attempt + 1,
                    truncate(&text, 160)
                );
                Delay::from(Duration::from_millis(250 * (attempt as u64 + 1))).await;
                continue;
            }

            return Err(Error::RustError(format!(
                "Solana RPC returned HTTP {status}: {}",
                truncate(&text, 200)
            )));
        }

        Err(Error::RustError("Solana RPC retries exhausted".to_owned()))
    }

    /// Top holders for the free profile: GeckoTerminal has no `top_holders`,
    /// so the largest token accounts come from Solana RPC. The two calls are
    /// independent and run together to keep a scan to one round trip.
    async fn fetch_top_holders_free(&self, address: &str) -> Result<Value> {
        let (largest, supply) = futures::join!(
            self.rpc_call("getTokenLargestAccounts", json!([address])),
            self.rpc_call("getTokenSupply", json!([address])),
        );
        top_holders_from_rpc(&largest?, &supply?)
            .ok_or_else(|| Error::RustError(format!("RPC returned no holders for {address}")))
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
    pub async fn fetch_chart_brief(&self, key: &str, snapshot: Value) -> Result<Value> {
        self.brief_with_ai(key, &snapshot).await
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

/// Builds the CoinGecko `top_holders` body from Solana JSON-RPC
/// `getTokenLargestAccounts` and `getTokenSupply` results, so the existing
/// `parse_token_facts` / `top10_excluding_lp` path consumes it unchanged. The
/// percentages are raw account shares: the free profile cannot label LP vaults
/// the way CoinGecko's holder feed does, so this is an underestimate of
/// non-LP concentration and never a fabricated LP-excluded number.
fn top_holders_from_rpc(largest: &Value, supply: &Value) -> Option<Value> {
    let accounts = largest.pointer("/result/value")?.as_array()?;
    let total = supply.pointer("/result/value/uiAmount")?.as_f64()?;
    if total <= 0.0 || accounts.is_empty() {
        return None;
    }
    let mut holders = Vec::new();
    for (rank, entry) in accounts.iter().take(20).enumerate() {
        let Some(address) = entry.get("address").and_then(Value::as_str) else {
            continue;
        };
        let Some(amount) = entry.get("uiAmount").and_then(Value::as_f64) else {
            continue;
        };
        holders.push(json!({
            "rank": rank + 1,
            "address": address,
            "amount": amount,
            "percentage": (amount / total) * 100.0,
        }));
    }
    if holders.is_empty() {
        return None;
    }
    Some(json!({ "data": { "attributes": { "holders": holders } } }))
}

/// 429 and 5xx are worth another attempt; a 4xx such as 401/404 is a
/// configuration or coverage gap and must surface immediately.
fn is_transient_status(status: u16) -> bool {
    status == 429 || status >= 500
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
                .map(|text| !text.chars().any(|character| character.is_numeric()))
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
    let Some(address) = address else {
        return actions;
    };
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rpc_top_holders_builds_the_coingecko_holders_shape() {
        let largest = json!({
            "jsonrpc": "2.0", "id": 1,
            "result": { "context": { "slot": 1 }, "value": [
                { "address": "A1", "amount": "30000", "decimals": 5, "uiAmount": 30000.0, "uiAmountString": "30000.0" },
                { "address": "A2", "amount": "20000", "decimals": 5, "uiAmount": 20000.0, "uiAmountString": "20000.0" }
            ] }
        });
        let supply = json!({
            "jsonrpc": "2.0", "id": 2,
            "result": { "context": { "slot": 1 }, "value": { "amount": "100000", "decimals": 5, "uiAmount": 100000.0, "uiAmountString": "100000.0" } }
        });
        let body = top_holders_from_rpc(&largest, &supply).unwrap();
        let holders = body
            .pointer("/data/attributes/holders")
            .unwrap()
            .as_array()
            .unwrap();
        assert_eq!(holders.len(), 2);
        assert_eq!(holders[0]["percentage"].as_f64(), Some(30.0));
        assert_eq!(holders[1]["percentage"].as_f64(), Some(20.0));
        // missing or empty RPC results yield None rather than a zero percentage
        assert!(top_holders_from_rpc(&json!({}), &supply).is_none());
        assert!(top_holders_from_rpc(&largest, &json!({})).is_none());
    }

    #[test]
    fn transient_upstream_statuses_retry_and_client_errors_do_not() {
        assert!(is_transient_status(429));
        assert!(is_transient_status(500));
        assert!(is_transient_status(502));
        assert!(is_transient_status(503));
        assert!(is_transient_status(504));
        assert!(!is_transient_status(400));
        assert!(!is_transient_status(401));
        assert!(!is_transient_status(404));
        assert!(!is_transient_status(200));
    }

    #[test]
    fn free_profile_ignores_the_coingecko_base_url_var() {
        // A deployment keeping COINGECKO_BASE_URL must not send the free profile
        // to the paid CoinGecko host without a key.
        let client = PriceClient::from_settings(
            Some("free"),
            Some("https://pro-api.coingecko.com/api/v3"),
            None,
            None,
        );
        assert_eq!(client.base_url, "https://api.geckoterminal.com/api/v2");
    }

    #[test]
    fn free_profile_points_at_geckoterminal_without_a_key() {
        let client =
            PriceClient::from_settings(Some("free"), None, Some("should-not-be-sent"), None);
        assert_eq!(client.base_url, "https://api.geckoterminal.com/api/v2");
        assert_eq!(client.api_key, None);
        assert_eq!(client.profile, Profile::Free);
    }

    #[test]
    fn default_profile_stays_coingecko_with_key() {
        let client = PriceClient::from_settings(None, None, Some("k"), None);
        assert_eq!(client.base_url, DEFAULT_BASE_URL);
        assert_eq!(client.api_key.as_deref(), Some("k"));
        assert_eq!(client.profile, Profile::CoinGecko);
    }

    #[test]
    fn free_profile_rewrites_onchain_paths() {
        let client = PriceClient::from_settings(Some("free"), None, None, None);
        let path = client.endpoint("/onchain/networks/solana/tokens/abc/info");
        assert_eq!(path, "/networks/solana/tokens/abc/info");
        let price = client.endpoint(
            "/onchain/simple/networks/solana/token_price/abc?include_24hr_price_change=true",
        );
        assert_eq!(
            price,
            "/simple/networks/solana/token_price/abc?include_24hr_price_change=true"
        );
        let coingecko = PriceClient::from_settings(None, None, None, None);
        assert_eq!(
            coingecko.endpoint("/onchain/networks/solana/tokens/abc/info"),
            "/onchain/networks/solana/tokens/abc/info"
        );
    }

    #[test]
    fn rejects_ai_messages_that_contain_digits() {
        let invented = json!([{
            "title": "WIF buy",
            "body": "Forecast implies a 17.8% increase."
        }]);
        assert!(!brief_messages_have_no_digits(invented.as_array().unwrap()));
        let unicode_digits = json!([{
            "title": "WIF buy",
            "body": "Forecast implies a １７％ increase."
        }]);
        assert!(!brief_messages_have_no_digits(
            unicode_digits.as_array().unwrap()
        ));
        let supported = json!([{
            "title": "WIF buy",
            "body": "Momentum and forecast agree; the signal board carries the exact numbers."
        }]);
        assert!(brief_messages_have_no_digits(supported.as_array().unwrap()));
    }

    #[test]
    fn ai_brief_drops_actions_when_no_token_address_is_valid() {
        let snapshot = json!({ "tokens": [{ "address": "mint-a" }] });
        let overall = json!([{
            "stance": "review",
            "tokenAddress": null,
            "title": "Overall",
            "body": "Summary",
            "actions": [{ "kind": "add_rule" }, { "kind": "open_token" }]
        }]);
        let messages = normalize_brief_messages(Some(&overall), &snapshot);
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0]["actions"].as_array().expect("actions").len(), 0);

        let token_message = json!([{
            "stance": "watch",
            "tokenAddress": "mint-a",
            "title": "BONK",
            "body": "Watch closely",
            "actions": [{ "kind": "open_token" }]
        }]);
        let messages = normalize_brief_messages(Some(&token_message), &snapshot);
        assert_eq!(messages[0]["actions"].as_array().expect("actions").len(), 1);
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

    #[test]
    fn quote_cache_stays_bounded_after_capacity() {
        QUOTE_CACHE.with(|cache| cache.borrow_mut().clear());
        for index in 0..CACHE_LIMIT {
            remember_quote(&format!("mint-{index}"), &json!({}), 1_000);
        }
        remember_quote("mint-overflow", &json!({}), 1_000);

        let len = QUOTE_CACHE.with(|cache| cache.borrow().len());
        assert!(len <= CACHE_LIMIT, "cache grew to {len}");
    }

    #[test]
    fn caches_history_payloads_for_sixty_seconds() {
        let key = "history-cache-test";
        HISTORY_CACHE.with(|cache| cache.borrow_mut().clear());
        let history = TokenHistory {
            address: "mint".to_owned(),
            pool: "pool".to_owned(),
            points: Vec::new(),
            reserve_usd: None,
            pool_age_hours: None,
            recent_buy_ratio: None,
            name: None,
            symbol: None,
            image: None,
            price_usd: None,
            change_24h: None,
        };

        remember_history(key, &history, 1_000);

        assert_eq!(cached_history(key, 1_059), Some(history.clone()));
        assert_eq!(cached_history(key, 1_060), None);
    }
}
