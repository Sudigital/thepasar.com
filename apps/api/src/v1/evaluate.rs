use serde::Deserialize;
use serde_json::{json, Value};
use thepasar_core::{evaluate, normalize_currency, normalize_subject, validate};
use worker::{Request, Response, Result, RouteContext};

use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

#[derive(Deserialize)]
struct RuleRequest {
    rule: Value,
    data: Value,
}

/// Evaluate a rule against caller-provided data. Useful for tests and dry runs.
pub async fn evaluate_rule(mut req: Request, _ctx: RouteContext<()>) -> Result<Response> {
    let body: RuleRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    if let Err(err) = validate(&body.rule) {
        return ApiError::unprocessable(err.to_string()).into_response();
    }

    match evaluate(&body.rule, &body.data) {
        Ok(result) => ok(&json!({ "result": result, "data": body.data })),
        Err(err) => ApiError::unprocessable(err.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
struct PriceRuleRequest {
    asset: String,
    #[serde(default = "default_currency")]
    currency: String,
    rule: Value,
}

fn default_currency() -> String {
    "usd".to_owned()
}

/// Fetch a CoinGecko snapshot and evaluate the rule against it.
pub async fn evaluate_price(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let body: PriceRuleRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    if let Err(err) = validate(&body.rule) {
        return ApiError::unprocessable(err.to_string()).into_response();
    }
    if let Err(err) = normalize_subject(&body.asset) {
        return ApiError::unprocessable(err.to_string()).into_response();
    }
    if let Err(err) = normalize_currency(&body.currency) {
        return ApiError::unprocessable(err.to_string()).into_response();
    }

    let client = PriceClient::from_env(&ctx.env);
    let snapshot = match client.fetch_snapshot(&body.asset, &body.currency).await {
        Ok(snapshot) => snapshot,
        Err(err) => return ApiError::upstream(err.to_string()).into_response(),
    };

    let result = match evaluate(&body.rule, &snapshot.to_value()) {
        Ok(result) => result,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };

    ok(&json!({ "result": result, "snapshot": snapshot }))
}
