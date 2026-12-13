use serde_json::json;
use thepasar_core::MonitorSpec;
use uuid::Uuid;
use worker::{Env, Request, Response, Result, RouteContext};

use super::error::{ok, ApiError};
use crate::monitor;

pub(crate) fn internal_secret_ok(req: &Request, env: &Env) -> bool {
    let expected = env
        .secret("INTERNAL_SECRET")
        .map(|value| value.to_string())
        .unwrap_or_default();
    if expected.is_empty() {
        return false;
    }

    let provided = req
        .headers()
        .get("x-internal-secret")
        .ok()
        .flatten()
        .unwrap_or_default();

    constant_time_eq(expected.as_bytes(), provided.as_bytes())
}

pub(crate) fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }

    let mut difference = 0u8;
    for (a, b) in left.iter().zip(right) {
        difference |= a ^ b;
    }
    difference == 0
}

/// Create and arm a per-monitor Durable Object.
pub async fn create_monitor(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if !internal_secret_ok(&req, &ctx.env) {
        return ApiError::not_found("monitor not found").into_response();
    }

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

pub async fn get_monitor(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if !internal_secret_ok(&req, &ctx.env) {
        return ApiError::not_found("monitor not found").into_response();
    }

    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("monitor id is required").into_response();
    };

    match monitor::get(&ctx.env, &id).await {
        Ok(Some(state)) => ok(&json!({ "monitor": state })),
        Ok(None) => ApiError::not_found("monitor not found").into_response(),
        Err(err) => ApiError::internal(err.to_string()).into_response(),
    }
}

pub async fn delete_monitor(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if !internal_secret_ok(&req, &ctx.env) {
        return ApiError::not_found("monitor not found").into_response();
    }

    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("monitor id is required").into_response();
    };

    match monitor::stop(&ctx.env, &id).await {
        Ok(Some(state)) => ok(&json!({ "monitor": state })),
        Ok(None) => ApiError::not_found("monitor not found").into_response(),
        Err(err) => ApiError::internal(err.to_string()).into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_secret_bytes_exactly() {
        assert!(constant_time_eq(b"secret", b"secret"));
        assert!(!constant_time_eq(b"secret", b"secreu"));
        assert!(!constant_time_eq(b"secret", b"secret!"));
    }
}
