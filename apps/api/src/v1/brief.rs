use serde_json::Value;
use worker::{Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

const MAX_TOKENS: usize = 6;
const MAX_BODY_BYTES: usize = 32 * 1024;
const MAX_ADDRESS_CHARS: usize = 64;

fn parse_snapshot(text: &str) -> std::result::Result<Value, ApiError> {
    if text.len() > MAX_BODY_BYTES {
        return Err(ApiError::payload_too_large(
            "chart brief request is too large",
        ));
    }
    let body: Value = serde_json::from_str(text)
        .map_err(|err| ApiError::bad_request(format!("invalid JSON body: {err}")))?;
    let tokens = body
        .get("tokens")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if tokens.is_empty() {
        return Err(ApiError::unprocessable("at least one token is required"));
    }
    if tokens.len() > MAX_TOKENS {
        return Err(ApiError::unprocessable("at most six tokens are supported"));
    }
    for token in &tokens {
        let address = token
            .get("address")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if address.is_empty() || address.chars().count() > MAX_ADDRESS_CHARS {
            return Err(ApiError::unprocessable("invalid token address"));
        }
    }
    Ok(body)
}

pub async fn chart_brief(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    let text = match req.text().await {
        Ok(text) => text,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let body = match parse_snapshot(&text) {
        Ok(body) => body,
        Err(err) => return err.into_response(),
    };
    let Some(openai_key) = ctx
        .env
        .secret("OPENAI_API_KEY")
        .ok()
        .map(|value| value.to_string())
        .filter(|value| !value.is_empty())
    else {
        return ApiError::upstream("chart brief unavailable").into_response();
    };
    let data = PriceClient::from_env(&ctx.env)
        .fetch_chart_brief(&openai_key, body)
        .await?;
    ok(&data)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rejects_oversized_or_invalid_snapshots() {
        let oversize = format!(
            r#"{{"tokens":[{{"address":"mint","symbol":"{}"}}]}}"#,
            "x".repeat(MAX_BODY_BYTES)
        );
        let error = parse_snapshot(&oversize).expect_err("oversize body");
        assert_eq!(error.status, 413);

        assert_eq!(parse_snapshot("{").expect_err("invalid JSON").status, 400);

        let empty = json!({ "tokens": [] }).to_string();
        assert_eq!(
            parse_snapshot(&empty).expect_err("empty tokens").status,
            422
        );

        let too_many = json!({
            "tokens": (0..=MAX_TOKENS)
                .map(|index| json!({ "address": format!("mint-{index}") }))
                .collect::<Vec<_>>()
        })
        .to_string();
        assert_eq!(
            parse_snapshot(&too_many)
                .expect_err("too many tokens")
                .status,
            422
        );

        let long_address = json!({
            "tokens": [{ "address": "x".repeat(65) }]
        })
        .to_string();
        assert_eq!(
            parse_snapshot(&long_address)
                .expect_err("long address")
                .status,
            422
        );

        let valid = parse_snapshot(r#"{"tokens":[{"address":"mint"}]}"#).expect("valid snapshot");
        assert_eq!(valid["tokens"][0]["address"], "mint");
    }
}
