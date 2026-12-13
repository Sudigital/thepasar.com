use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use thepasar_core::{evaluate, normalize_asset, normalize_currency, validate, MonitorSpec};
use uuid::Uuid;
use worker::*;

use crate::coingecko::PriceClient;
use crate::monitor;

struct ApiError {
    status: u16,
    message: String,
}

impl ApiError {
    fn new(status: u16, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }

    fn bad_request(message: impl Into<String>) -> Self {
        Self::new(400, message)
    }

    fn unprocessable(message: impl Into<String>) -> Self {
        Self::new(422, message)
    }

    fn not_found(message: impl Into<String>) -> Self {
        Self::new(404, message)
    }

    fn upstream(message: impl Into<String>) -> Self {
        Self::new(502, message)
    }

    fn internal(message: impl Into<String>) -> Self {
        Self::new(500, message)
    }

    fn into_response(self) -> Result<Response> {
        Ok(Response::from_json(&json!({ "error": self.message }))?.with_status(self.status))
    }
}

fn ok<T: Serialize>(body: &T) -> Result<Response> {
    Response::from_json(body)
}

#[derive(Serialize)]
struct Health {
    ok: bool,
    service: &'static str,
    version: &'static str,
}

pub async fn health(_req: Request, _ctx: RouteContext<()>) -> Result<Response> {
    ok(&Health {
        ok: true,
        service: "thepasar-api",
        version: env!("CARGO_PKG_VERSION"),
    })
}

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
    if let Err(err) = normalize_asset(&body.asset) {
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

/// Create and arm a per-monitor Durable Object.
pub async fn create_monitor(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let spec: MonitorSpec = match req.json().await {
        Ok(spec) => spec,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    let id = Uuid::new_v4().to_string();
    let config = match spec.into_config(id) {
        Ok(config) => config,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };

    match monitor::start(&ctx.env, &config).await {
        Ok(state) => Ok(Response::from_json(&json!({ "monitor": state }))?.with_status(201)),
        Err(err) => ApiError::internal(format!("failed to start monitor: {err}")).into_response(),
    }
}

pub async fn get_monitor(_req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("monitor id is required").into_response();
    };

    match monitor::get(&ctx.env, &id).await {
        Ok(Some(state)) => ok(&json!({ "monitor": state })),
        Ok(None) => ApiError::not_found("monitor not found").into_response(),
        Err(err) => ApiError::internal(err.to_string()).into_response(),
    }
}

pub async fn delete_monitor(_req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("monitor id is required").into_response();
    };

    match monitor::stop(&ctx.env, &id).await {
        Ok(Some(state)) => ok(&json!({ "monitor": state })),
        Ok(None) => ApiError::not_found("monitor not found").into_response(),
        Err(err) => ApiError::internal(err.to_string()).into_response(),
    }
}

pub fn preflight(origin: &str) -> Result<Response> {
    let mut response = Response::empty()?.with_status(204);
    apply_cors(&mut response, origin)?;
    Ok(response)
}

pub fn apply_cors(response: &mut Response, origin: &str) -> Result<()> {
    let headers = response.headers_mut();
    headers.set("access-control-allow-origin", origin)?;
    headers.set("access-control-allow-methods", "GET, POST, DELETE, OPTIONS")?;
    headers.set("access-control-allow-headers", "content-type")?;
    headers.set("access-control-max-age", "86400")?;
    headers.set("vary", "origin")?;
    Ok(())
}
