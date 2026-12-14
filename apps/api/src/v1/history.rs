use serde::Deserialize;
use serde_json::json;
use thepasar_core::normalize_token_address;
use worker::{Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

const MAX_ADDRESSES: usize = 6;
const MAX_LIMIT: u32 = 500;

#[derive(Deserialize)]
struct HistoryRequest {
    addresses: Vec<String>,
    #[serde(default)]
    timeframe: Option<String>,
    #[serde(default)]
    limit: Option<u32>,
}

/// Overlay OHLCV closes for several mints, using each mint's deepest pool.
pub async fn history(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    handle_history(req, ctx, false).await
}

/// Public read-only history for the demo watchlist.
pub async fn demo_history(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    handle_history(req, ctx, true).await
}

async fn handle_history(mut req: Request, ctx: RouteContext<()>, demo: bool) -> Result<Response> {
    let body: HistoryRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    if body.addresses.is_empty() {
        return ApiError::bad_request("at least one address is required").into_response();
    }
    if body.addresses.len() > MAX_ADDRESSES {
        return ApiError::unprocessable(format!("at most {MAX_ADDRESSES} addresses per request"))
            .into_response();
    }

    let timeframe = match body.timeframe.as_deref() {
        Some("day") => "day",
        Some("hour") | None => "hour",
        Some("minute") => "minute",
        Some(_) => {
            return ApiError::unprocessable("timeframe must be minute, hour, or day")
                .into_response()
        }
    };
    let limit = body.limit.unwrap_or(24).clamp(1, MAX_LIMIT);

    for address in &body.addresses {
        let normalized = match normalize_token_address(address) {
            Ok(normalized) => normalized,
            Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
        };
        if demo && !super::is_demo_address(&normalized) {
            return ApiError::unprocessable("demo history only supports the demo watchlist")
                .into_response();
        }
    }

    let client = PriceClient::from_env(&ctx.env);
    let results = futures::future::join_all(
        body.addresses
            .iter()
            .map(|address| client.fetch_token_history(address, timeframe, limit)),
    )
    .await;

    let mut series = Vec::new();
    let mut errors = Vec::new();
    for (address, result) in body.addresses.iter().zip(results) {
        match result {
            Ok(history) => series.push(history),
            Err(err) => errors.push(json!({ "address": address, "error": err.to_string() })),
        }
    }

    ok(&json!({ "series": series, "errors": errors }))
}
