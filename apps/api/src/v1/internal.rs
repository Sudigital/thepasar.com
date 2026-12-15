use serde::Deserialize;
use serde_json::{json, Value};
use worker::wasm_bindgen::JsValue;
use worker::{Env, Error, Fetch, Method, Request, RequestInit, Response, Result, RouteContext};

use super::alerts::{
    enrich_token, link_confirmation_html, message_body, watch_rule_alert_html, web_base_url,
    RuleCondition,
};
use super::db::Db;
use super::error::{ok, ApiError};
use super::monitors::{constant_time_eq, internal_secret_ok};

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
struct SignalPayload {
    monitor_id: String,
    asset: String,
    snapshot: Value,
}

fn rationale(address: &str, snapshot: &Value) -> String {
    let price = snapshot
        .get("price")
        .and_then(Value::as_f64)
        .map(|value| format!("${value}"))
        .unwrap_or_else(|| "an unavailable price".to_owned());
    let liquidity = snapshot
        .get("liquidity_usd")
        .and_then(Value::as_f64)
        .map(|value| format!("${value}"))
        .unwrap_or_else(|| "unavailable".to_owned());
    format!(
        "{address} matched your watch rule at {price}. Liquidity is {liquidity}. \
         Verdict by ThePasar; data by Coingecko API."
    )
}

pub(crate) async fn send_message(env: &Env, chat_id: &str, text: &str) -> Result<()> {
    let token = env.secret("TELEGRAM_BOT_TOKEN")?.to_string();
    let body = message_body(chat_id, text);
    let mut init = RequestInit::new();
    init.with_method(Method::Post);
    init.with_body(Some(JsValue::from_str(&serde_json::to_string(&body)?)));
    let mut request = Request::new_with_init(
        &format!("https://api.telegram.org/bot{token}/sendMessage"),
        &init,
    )?;
    request
        .headers_mut()?
        .set("content-type", "application/json")?;
    let response = Fetch::Request(request).send().await?;
    if !(200..300).contains(&response.status_code()) {
        return Err(Error::RustError("telegram sendMessage failed".to_owned()));
    }
    Ok(())
}

/// Internal webhook from the Durable Object monitor.
pub async fn signal(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if !internal_secret_ok(&req, &ctx.env) {
        return ApiError::not_found("not found").into_response();
    }
    let body: SignalPayload = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "SELECT id, user_id, telegram_enabled, conditions FROM watch_rules \
             WHERE monitor_id = $1 LIMIT 1",
            vec![json!(body.monitor_id)],
        )
        .await?;
    let Some(rule) = rows.first() else {
        return ApiError::not_found("unknown monitor").into_response();
    };
    let user_id = rule
        .get("user_id")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    let conditions = rule
        .get("conditions")
        .cloned()
        .and_then(|value| serde_json::from_value::<RuleCondition>(value).ok());
    let rationale = rationale(&body.asset, &body.snapshot);

    db.query(
        "INSERT INTO signals (user_id, rule_id, address, snapshot, verdict, reasons, rationale) \
         VALUES ($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7)",
        vec![
            json!(user_id),
            rule.get("id").cloned().unwrap_or(Value::Null),
            json!(body.asset),
            json!(serde_json::to_string(&body.snapshot)?),
            json!("watch_rule"),
            json!(serde_json::to_string(&["Your watch rule matched."])?),
            json!(rationale),
        ],
    )
    .await?;

    if rule
        .get("telegram_enabled")
        .and_then(Value::as_bool)
        .unwrap_or(false)
    {
        let links = db
            .query(
                "SELECT chat_id FROM telegram_links WHERE user_id = $1 LIMIT 1",
                vec![json!(user_id)],
            )
            .await?;
        if let Some(chat_id) = links
            .first()
            .and_then(|row| row.get("chat_id"))
            .and_then(Value::as_str)
        {
            let check = enrich_token(&ctx.env, &body.asset).await;
            let text = watch_rule_alert_html(
                &web_base_url(&ctx.env),
                &body.asset,
                conditions.as_ref(),
                &body.snapshot,
                check.as_ref(),
                false,
            );
            let _ = send_message(&ctx.env, chat_id, &text).await;
        }
    }

    ok(&json!({ "ok": true }))
}

#[derive(Deserialize)]
struct TelegramUpdate {
    #[serde(default)]
    message: Option<TelegramMessage>,
}

#[derive(Deserialize)]
struct TelegramMessage {
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    chat: Option<TelegramChat>,
}

#[derive(Deserialize)]
struct TelegramChat {
    #[serde(default)]
    id: Option<i64>,
}

pub async fn telegram(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let provided = req
        .headers()
        .get("x-telegram-bot-api-secret-token")?
        .unwrap_or_default();
    let expected = ctx
        .env
        .secret("TELEGRAM_WEBHOOK_SECRET")
        .map(|value| value.to_string())
        .unwrap_or_default();
    if expected.is_empty() || !constant_time_eq(expected.as_bytes(), provided.as_bytes()) {
        return ApiError::not_found("not found").into_response();
    }

    let update: TelegramUpdate = match req.json().await {
        Ok(update) => update,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let Some(message) = update.message else {
        return ok(&json!({ "ok": true }));
    };
    let Some(code) = message
        .text
        .as_deref()
        .and_then(|text| text.strip_prefix("/start "))
        .map(str::trim)
        .filter(|code| !code.is_empty())
    else {
        return ok(&json!({ "ok": true }));
    };
    let Some(chat_id) = message.chat.and_then(|chat| chat.id) else {
        return ok(&json!({ "ok": true }));
    };

    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "UPDATE telegram_links SET chat_id = $1, linked_at = now() \
             WHERE code = $2 AND linked_at IS NULL RETURNING user_id",
            vec![json!(chat_id.to_string()), json!(code)],
        )
        .await?;
    if !rows.is_empty() {
        let text = link_confirmation_html(&web_base_url(&ctx.env));
        let _ = send_message(&ctx.env, &chat_id.to_string(), &text).await;
    }
    ok(&json!({ "ok": true }))
}
