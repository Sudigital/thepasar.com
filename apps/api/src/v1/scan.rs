use serde::Deserialize;
use thepasar_core::{check, normalize_token_address};
use worker::{Request, Response, Result, RouteContext};

use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

#[derive(Deserialize)]
struct ScanRequest {
    address: String,
}

/// Fetch a Solana token check from CoinGecko and return the safety card.
pub async fn scan(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let body: ScanRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    if let Err(err) = normalize_token_address(&body.address) {
        return ApiError::unprocessable(err.to_string()).into_response();
    }

    let facts = match PriceClient::from_env(&ctx.env)
        .fetch_token_facts(&body.address)
        .await
    {
        Ok(facts) => facts,
        Err(err) => return ApiError::upstream(err.to_string()).into_response(),
    };

    ok(&check(facts))
}
