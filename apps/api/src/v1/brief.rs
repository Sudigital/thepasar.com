use serde_json::Value;
use worker::{Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

const MAX_TOKENS: usize = 6;

pub async fn chart_brief(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    let body: Value = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let tokens = body
        .get("tokens")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if tokens.is_empty() {
        return ApiError::unprocessable("at least one token is required").into_response();
    }
    if tokens.len() > MAX_TOKENS {
        return ApiError::unprocessable("at most six tokens are supported").into_response();
    }
    for token in &tokens {
        let address = token
            .get("address")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if address.is_empty() || address.chars().count() > 64 {
            return ApiError::unprocessable("invalid token address").into_response();
        }
    }
    let openai_key = ctx
        .env
        .secret("OPENAI_API_KEY")
        .ok()
        .map(|value| value.to_string())
        .filter(|value| !value.is_empty());
    let data = PriceClient::from_env(&ctx.env)
        .fetch_chart_brief(openai_key.as_deref(), body)
        .await?;
    ok(&data)
}
