use std::time::Duration;

use serde_json::Value;
use thepasar_core::{normalize_asset, normalize_currency, parse_simple_price, MarketSnapshot};
use worker::{console_warn, Delay, Env, Error, Fetch, Method, Request, Result};

const DEFAULT_BASE_URL: &str = "https://api.coingecko.com/api/v3";
const MAX_ATTEMPTS: usize = 3;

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
        let asset = normalize_asset(asset).map_err(|err| Error::RustError(err.to_string()))?;
        let currency =
            normalize_currency(currency).map_err(|err| Error::RustError(err.to_string()))?;

        let url = format!(
            "{}/simple/price?ids={asset}&vs_currencies={currency}&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true&include_last_updated_at=true",
            self.base_url
        );

        for attempt in 0..MAX_ATTEMPTS {
            let mut request = Request::new(&url, Method::Get)?;
            let headers = request.headers_mut()?;
            headers.set("accept", "application/json")?;
            if let Some(api_key) = &self.api_key {
                headers.set("x-cg-demo-api-key", api_key)?;
            }

            let mut response = Fetch::Request(request).send().await?;
            let status = response.status_code();

            if (200..300).contains(&status) {
                let body: Value = response.json().await?;
                return parse_simple_price(&asset, &currency, &body)
                    .map_err(|err| Error::RustError(err.to_string()));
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
}

fn truncate(text: &str, max_chars: usize) -> String {
    let mut truncated: String = text.chars().take(max_chars).collect();
    if text.chars().count() > max_chars {
        truncated.push('…');
    }
    truncated
}
