use futures::StreamExt;
use serde_json::Value;
use worker::{Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

const MAX_TOKENS: usize = 6;
const MAX_BODY_BYTES: usize = 32 * 1024;
const MAX_ADDRESS_CHARS: usize = 64;

fn append_bounded(bytes: &mut Vec<u8>, chunk: &[u8]) -> std::result::Result<(), ApiError> {
    if bytes.len().saturating_add(chunk.len()) > MAX_BODY_BYTES {
        return Err(ApiError::payload_too_large(
            "chart brief request is too large",
        ));
    }
    bytes.extend_from_slice(chunk);
    Ok(())
}

async fn read_limited_body(req: &mut Request) -> std::result::Result<String, ApiError> {
    let declared_length = req
        .headers()
        .get("content-length")
        .ok()
        .flatten()
        .and_then(|value| value.trim().parse::<usize>().ok());
    if declared_length.is_some_and(|length| length > MAX_BODY_BYTES) {
        return Err(ApiError::payload_too_large(
            "chart brief request is too large",
        ));
    }
    let mut stream = req
        .stream()
        .map_err(|err| ApiError::bad_request(format!("invalid JSON body: {err}")))?;
    let mut bytes = Vec::with_capacity(declared_length.unwrap_or(0).min(MAX_BODY_BYTES));
    while let Some(chunk) = stream.next().await {
        let chunk =
            chunk.map_err(|err| ApiError::bad_request(format!("invalid JSON body: {err}")))?;
        append_bounded(&mut bytes, &chunk)?;
    }
    String::from_utf8(bytes)
        .map_err(|err| ApiError::bad_request(format!("invalid JSON body: {err}")))
}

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
    let text = match read_limited_body(&mut req).await {
        Ok(text) => text,
        Err(err) => return err.into_response(),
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

    #[test]
    fn enforces_body_limit_while_streaming() {
        let mut bytes = Vec::new();
        let chunk = vec![b'x'; MAX_BODY_BYTES];
        assert!(append_bounded(&mut bytes, &chunk).is_ok());
        let error = append_bounded(&mut bytes, b"x").expect_err("over limit");
        assert_eq!(error.status, 413);
        assert_eq!(bytes.len(), MAX_BODY_BYTES);
    }
}
