use serde::Deserialize;
use serde_json::{json, Value};
use thepasar_core::monitor::{MAX_INTERVAL_SECS, MIN_INTERVAL_SECS};
use thepasar_core::strategy::StrategyConfig;
use thepasar_core::{normalize_token_address, MonitorSpec};
use uuid::Uuid;
use worker::{console_warn, Env, Fetch, Method, Request, Response, Result, RouteContext};

use super::alerts::{enrich_token, watch_rule_alert_html, web_base_url, RuleCondition};
use super::auth::{self, Claims};
use super::db::Db;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;
use crate::jev::JevClient;
use crate::monitor;

async fn claims(req: &Request, env: &Env) -> std::result::Result<Claims, Response> {
    auth::require(req, env).await.map_err(|_| {
        ApiError::unauthorized("invalid token")
            .into_response()
            .unwrap_or_else(|_| Response::error("invalid token", 401).unwrap())
    })
}

fn address_row(row: &Value) -> Value {
    json!({
        "id": row.get("id"),
        "address": row.get("address"),
        "label": row.get("label"),
        "createdAt": row.get("created_at"),
    })
}

fn rule_row(row: &Value) -> Value {
    json!({
        "id": row.get("id"),
        "address": row.get("address"),
        "conditions": row.get("conditions"),
        "intervalSecs": row.get("interval_secs"),
        "telegramEnabled": row.get("telegram_enabled"),
        "active": row.get("active"),
        "monitorId": row.get("monitor_id"),
        "jev": row.get("jev"),
        "createdAt": row.get("created_at"),
    })
}

fn prediction_row(row: &Value) -> Value {
    json!({
        "id": row.get("id"),
        "address": row.get("address"),
        "direction": row.get("direction"),
        "targetPrice": row.get("target_price"),
        "entryPrice": row.get("entry_price"),
        "entryAt": row.get("entry_at"),
        "horizonHours": row.get("horizon_hours"),
        "note": row.get("note"),
        "jev": row.get("jev"),
        "createdAt": row.get("created_at"),
    })
}

async fn strategy_decision(
    env: &Env,
    address: &str,
    condition: &RuleCondition,
    interval: u64,
) -> Option<Value> {
    let facts = PriceClient::from_env(env)
        .fetch_token_facts(address)
        .await
        .ok()?;
    let token = serde_json::to_value(facts).ok()?;
    let state = json!({
        "token": token,
        "strategy": {
            "metric": condition.metric,
            "operator": condition.operator,
            "value": condition.value,
            "intervalSecs": interval,
        }
    });
    let question = json!({
        "type": "choice",
        "instructions": "Should this watch strategy be added now? Judge whether the token facts support this rule and cadence.",
        "criteria": {
            "add": "The evidence supports adding this strategy now.",
            "wait": "The evidence is mixed; wait for confirmation.",
            "skip": "The evidence argues against this strategy."
        }
    });
    match JevClient::from_env(env)
        .decide("strategy", state, question)
        .await
    {
        Ok(decision) => serde_json::to_value(decision).ok(),
        Err(err) => {
            console_warn!("JEV strategy: {err}");
            None
        }
    }
}

async fn prediction_decision(
    env: &Env,
    address: &str,
    direction: &str,
    target: f64,
    horizon: i64,
) -> Option<Value> {
    let facts = PriceClient::from_env(env)
        .fetch_token_facts(address)
        .await
        .ok()?;
    let token = serde_json::to_value(facts).ok()?;
    let above = direction == "up";
    let state = json!({
        "token": token,
        "prediction": {
            "direction": direction,
            "targetPrice": target,
            "horizonHours": horizon,
        }
    });
    let question = json!({
        "type": "noul",
        "instructions": format!(
            "Will the token price be {} the target price at the horizon? Use only the provided token facts and prediction settings.",
            if above { "above" } else { "below" }
        )
    });
    match JevClient::from_env(env)
        .decide("prediction", state, question)
        .await
    {
        Ok(decision) => serde_json::to_value(decision).ok(),
        Err(err) => {
            console_warn!("JEV prediction: {err}");
            None
        }
    }
}

fn signal_row(row: &Value) -> Value {
    json!({
        "id": row.get("id"),
        "ruleId": row.get("rule_id"),
        "address": row.get("address"),
        "snapshot": row.get("snapshot"),
        "verdict": row.get("verdict"),
        "reasons": row.get("reasons"),
        "rationale": row.get("rationale"),
        "createdAt": row.get("created_at"),
    })
}

pub async fn me(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    db.ensure_user(&claims.sub, claims.email.as_deref()).await?;
    ok(&json!({ "user": { "sub": claims.sub, "email": claims.email } }))
}

pub async fn addresses(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "SELECT id, address, label, created_at FROM watch_addresses \
             WHERE user_id = $1 ORDER BY created_at DESC",
            vec![json!(claims.sub)],
        )
        .await?;
    ok(&json!({ "addresses": rows.iter().map(address_row).collect::<Vec<_>>() }))
}

#[derive(Deserialize)]
struct AddressRequest {
    address: String,
    #[serde(default)]
    label: Option<String>,
}

pub async fn add_address(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let body: AddressRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let address = match normalize_token_address(&body.address) {
        Ok(address) => address,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };
    let label = body
        .label
        .map(|label| label.trim().to_owned())
        .filter(|label| !label.is_empty());

    let db = Db::from_env(&ctx.env)?;
    db.ensure_user(&claims.sub, claims.email.as_deref()).await?;
    let rows = db
        .query(
            "INSERT INTO watch_addresses (user_id, address, label) VALUES ($1, $2, $3) \
             ON CONFLICT (user_id, address) DO UPDATE SET label = EXCLUDED.label \
             RETURNING id, address, label, created_at",
            vec![json!(claims.sub), json!(address), json!(label)],
        )
        .await?;
    let Some(row) = rows.first() else {
        return ApiError::internal("insert returned no row").into_response();
    };
    Ok(Response::from_json(&json!({ "address": address_row(row) }))?.with_status(201))
}

pub async fn delete_address(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("address not found").into_response();
    };
    if Uuid::parse_str(&id).is_err() {
        return ApiError::not_found("address not found").into_response();
    }

    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "DELETE FROM watch_addresses WHERE id = $1 AND user_id = $2 RETURNING id",
            vec![json!(id), json!(claims.sub)],
        )
        .await?;
    if rows.is_empty() {
        return ApiError::not_found("address not found").into_response();
    }
    ok(&json!({ "ok": true }))
}

fn compile_rule(condition: &RuleCondition) -> std::result::Result<Value, ApiError> {
    let metric = condition.metric.as_str();
    if !matches!(
        metric,
        "price" | "change_24h" | "liquidity_usd" | "top10_holder_pct"
    ) {
        return Err(ApiError::unprocessable("invalid condition metric"));
    }
    let operator = match condition.operator.as_str() {
        "lt" => "<",
        "gt" => ">",
        "lte" => "<=",
        "gte" => ">=",
        _ => return Err(ApiError::unprocessable("invalid condition operator")),
    };
    if !condition.value.is_finite() {
        return Err(ApiError::unprocessable("invalid condition value"));
    }
    match metric {
        "price" | "liquidity_usd" if condition.value <= 0.0 => {
            return Err(ApiError::unprocessable(
                "price and liquidity thresholds must be positive",
            ));
        }
        "top10_holder_pct" if condition.value < 0.01 || condition.value > 100.0 => {
            return Err(ApiError::unprocessable(
                "top-10 holder threshold must be between 0.01 and 100",
            ));
        }
        _ => {}
    }
    Ok(json!({ operator: [{ "var": metric }, condition.value] }))
}

pub async fn rules(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "SELECT id, address, conditions, interval_secs, telegram_enabled, active, \
             monitor_id, jev, created_at FROM watch_rules WHERE user_id = $1 ORDER BY created_at DESC",
            vec![json!(claims.sub)],
        )
        .await?;
    ok(&json!({ "rules": rows.iter().map(rule_row).collect::<Vec<_>>() }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuleRequest {
    address: String,
    conditions: RuleCondition,
    #[serde(default)]
    interval_secs: Option<u64>,
    #[serde(default)]
    telegram_enabled: Option<bool>,
}

pub async fn add_rule(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let body: RuleRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let address = match normalize_token_address(&body.address) {
        Ok(address) => address,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };
    let rule = match compile_rule(&body.conditions) {
        Ok(rule) => rule,
        Err(error) => return error.into_response(),
    };
    let interval = body
        .interval_secs
        .unwrap_or(300)
        .clamp(MIN_INTERVAL_SECS, MAX_INTERVAL_SECS);

    let jev = strategy_decision(&ctx.env, &address, &body.conditions, interval).await;
    let monitor_id = Uuid::new_v4().to_string();
    let public_base = ctx.env.var("PUBLIC_BASE_URL")?.to_string();
    let spec = MonitorSpec {
        asset: address.clone(),
        currency: "usd".to_owned(),
        rule,
        interval_secs: interval,
        max_checks: None,
        webhook_url: Some(format!(
            "{}/v1/internal/signals",
            public_base.trim_end_matches('/')
        )),
        expires_at: None,
    };
    let config = match spec.into_config(monitor_id.clone()) {
        Ok(config) => config,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };

    let db = Db::from_env(&ctx.env)?;
    db.ensure_user(&claims.sub, claims.email.as_deref()).await?;
    let rows = db
        .query(
            "INSERT INTO watch_rules (user_id, address, conditions, interval_secs, \
             telegram_enabled, monitor_id, next_check_at, jev) VALUES ($1, $2, $3::jsonb, $4, $5, $6, \
             now() + make_interval(secs => $4::int), $7) \
             RETURNING id, address, conditions, interval_secs, telegram_enabled, active, \
             monitor_id, jev, created_at",
            vec![
                json!(claims.sub),
                json!(address),
                json!(serde_json::to_string(&body.conditions)?),
                json!(interval as i64),
                json!(body.telegram_enabled.unwrap_or(true)),
                json!(monitor_id),
                json!(jev),
            ],
        )
        .await?;
    let Some(row) = rows.first() else {
        return ApiError::internal("insert returned no row").into_response();
    };
    let rule_id = row
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned();
    if let Err(err) = monitor::start(&ctx.env, &config).await {
        let _ = db
            .query(
                "DELETE FROM watch_rules WHERE id = $1 AND user_id = $2",
                vec![json!(rule_id), json!(claims.sub)],
            )
            .await;
        return Err(err);
    }
    Ok(Response::from_json(&json!({ "rule": rule_row(row) }))?.with_status(201))
}

pub async fn update_rule(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("rule not found").into_response();
    };
    if Uuid::parse_str(&id).is_err() {
        return ApiError::not_found("rule not found").into_response();
    }
    let body: RuleRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let address = match normalize_token_address(&body.address) {
        Ok(address) => address,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };
    let rule = match compile_rule(&body.conditions) {
        Ok(rule) => rule,
        Err(error) => return error.into_response(),
    };
    let interval = body
        .interval_secs
        .unwrap_or(300)
        .clamp(MIN_INTERVAL_SECS, MAX_INTERVAL_SECS);

    let db = Db::from_env(&ctx.env)?;
    let existing = db
        .query(
            "SELECT monitor_id FROM watch_rules WHERE id = $1 AND user_id = $2",
            vec![json!(id), json!(claims.sub)],
        )
        .await?;
    let Some(row) = existing.first() else {
        return ApiError::not_found("rule not found").into_response();
    };
    let old_monitor_id = row
        .get("monitor_id")
        .and_then(Value::as_str)
        .map(str::to_owned);

    let jev = strategy_decision(&ctx.env, &address, &body.conditions, interval).await;
    let monitor_id = Uuid::new_v4().to_string();
    let public_base = ctx.env.var("PUBLIC_BASE_URL")?.to_string();
    let spec = MonitorSpec {
        asset: address.clone(),
        currency: "usd".to_owned(),
        rule,
        interval_secs: interval,
        max_checks: None,
        webhook_url: Some(format!(
            "{}/v1/internal/signals",
            public_base.trim_end_matches('/')
        )),
        expires_at: None,
    };
    let config = match spec.into_config(monitor_id.clone()) {
        Ok(config) => config,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };
    monitor::start(&ctx.env, &config).await?;

    let rows = db
        .query(
            "UPDATE watch_rules SET address = $3, conditions = $4::jsonb, interval_secs = $5, \
             telegram_enabled = $6, monitor_id = $7, jev = $8, \
             next_check_at = now() + make_interval(secs => $5::int) \
             WHERE id = $1 AND user_id = $2 \
             RETURNING id, address, conditions, interval_secs, telegram_enabled, active, \
             monitor_id, jev, created_at",
            vec![
                json!(id),
                json!(claims.sub),
                json!(address),
                json!(serde_json::to_string(&body.conditions)?),
                json!(interval as i64),
                json!(body.telegram_enabled.unwrap_or(true)),
                json!(monitor_id.clone()),
                json!(jev),
            ],
        )
        .await?;
    let Some(row) = rows.first() else {
        let _ = monitor::stop(&ctx.env, &monitor_id).await;
        return ApiError::not_found("rule not found").into_response();
    };
    if let Some(old_monitor_id) = old_monitor_id {
        if let Err(err) = monitor::stop(&ctx.env, &old_monitor_id).await {
            console_warn!("rule {id} old monitor stop failed: {err}");
        }
    }
    ok(&json!({ "rule": rule_row(row) }))
}

pub async fn delete_rule(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("rule not found").into_response();
    };
    if Uuid::parse_str(&id).is_err() {
        return ApiError::not_found("rule not found").into_response();
    }

    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "DELETE FROM watch_rules WHERE id = $1 AND user_id = $2 RETURNING monitor_id",
            vec![json!(id), json!(claims.sub)],
        )
        .await?;
    let Some(row) = rows.first() else {
        return ApiError::not_found("rule not found").into_response();
    };
    if let Some(monitor_id) = row.get("monitor_id").and_then(Value::as_str) {
        if let Err(err) = monitor::stop(&ctx.env, monitor_id).await {
            console_warn!("rule {id} monitor stop failed: {err}");
        }
    }
    ok(&json!({ "ok": true }))
}

pub async fn signals(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "SELECT id, rule_id, address, snapshot, verdict, reasons, rationale, created_at \
             FROM signals WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
            vec![json!(claims.sub)],
        )
        .await?;
    ok(&json!({ "signals": rows.iter().map(signal_row).collect::<Vec<_>>() }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PredictionRequest {
    address: String,
    direction: String,
    target_price: f64,
    #[serde(default)]
    entry_price: Option<f64>,
    #[serde(default)]
    horizon_hours: Option<i64>,
    #[serde(default)]
    note: Option<String>,
}

pub async fn predictions(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "SELECT id, address, direction, target_price::float8 AS target_price, \
             entry_price::float8 AS entry_price, entry_at, horizon_hours, note, jev, \
             created_at FROM predictions \
             WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
            vec![json!(claims.sub)],
        )
        .await?;
    ok(&json!({ "predictions": rows.iter().map(prediction_row).collect::<Vec<_>>() }))
}

pub async fn add_prediction(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let body: PredictionRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let address = match normalize_token_address(&body.address) {
        Ok(address) => address,
        Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
    };
    let direction = body.direction.trim().to_owned();
    if !matches!(direction.as_str(), "up" | "down") {
        return ApiError::unprocessable("direction must be up or down").into_response();
    }
    if !body.target_price.is_finite() || body.target_price <= 0.0 {
        return ApiError::unprocessable("target price must be positive").into_response();
    }
    if body
        .entry_price
        .is_some_and(|value| !value.is_finite() || value <= 0.0)
    {
        return ApiError::unprocessable("entry price must be positive").into_response();
    }
    if let Some(entry) = body.entry_price {
        let wrong_side = if direction == "up" {
            body.target_price <= entry
        } else {
            body.target_price >= entry
        };
        if wrong_side {
            return ApiError::unprocessable(
                "target must be above entry for an up call and below entry for a down call",
            )
            .into_response();
        }
    }
    let horizon = body.horizon_hours.unwrap_or(168);
    if !matches!(horizon, 24 | 168 | 720) {
        return ApiError::unprocessable("horizon must be 24, 168, or 720 hours").into_response();
    }
    let note = body
        .note
        .map(|note| note.trim().to_owned())
        .filter(|note| !note.is_empty());
    if note.as_ref().is_some_and(|note| note.chars().count() > 280) {
        return ApiError::unprocessable("note must be 280 characters or fewer").into_response();
    }

    let jev = prediction_decision(&ctx.env, &address, &direction, body.target_price, horizon).await;

    let db = Db::from_env(&ctx.env)?;
    db.ensure_user(&claims.sub, claims.email.as_deref()).await?;
    let rows = db
        .query(
            "INSERT INTO predictions (user_id, address, direction, target_price, \
             entry_price, entry_at, horizon_hours, note, jev) \
             VALUES ($1, $2, $3, $4, $5, now(), $6, $7, $8) \
             RETURNING id, address, direction, target_price::float8 AS target_price, \
             entry_price::float8 AS entry_price, entry_at, horizon_hours, note, jev, \
             created_at",
            vec![
                json!(claims.sub),
                json!(address),
                json!(direction),
                json!(body.target_price),
                json!(body.entry_price),
                json!(horizon),
                json!(note),
                json!(jev),
            ],
        )
        .await?;
    let Some(row) = rows.first() else {
        return ApiError::internal("insert returned no row").into_response();
    };
    Ok(Response::from_json(&json!({ "prediction": prediction_row(row) }))?.with_status(201))
}

pub async fn delete_prediction(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("prediction not found").into_response();
    };
    if Uuid::parse_str(&id).is_err() {
        return ApiError::not_found("prediction not found").into_response();
    }

    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "DELETE FROM predictions WHERE id = $1 AND user_id = $2 RETURNING id",
            vec![json!(id), json!(claims.sub)],
        )
        .await?;
    if rows.is_empty() {
        return ApiError::not_found("prediction not found").into_response();
    }
    ok(&json!({ "ok": true }))
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum DecisionRequest {
    #[serde(rename_all = "camelCase")]
    Strategy {
        address: String,
        conditions: RuleCondition,
        #[serde(default)]
        interval_secs: Option<u64>,
    },
    #[serde(rename_all = "camelCase")]
    Prediction {
        address: String,
        direction: String,
        target_price: f64,
        #[serde(default)]
        horizon_hours: Option<i64>,
    },
}

pub async fn preview(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if let Err(response) = claims(&req, &ctx.env).await {
        return Ok(response);
    }
    let body: DecisionRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };

    match body {
        DecisionRequest::Strategy {
            address,
            conditions,
            interval_secs,
        } => {
            let address = match normalize_token_address(&address) {
                Ok(address) => address,
                Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
            };
            if let Err(error) = compile_rule(&conditions) {
                return error.into_response();
            }
            let interval = interval_secs
                .unwrap_or(300)
                .clamp(MIN_INTERVAL_SECS, MAX_INTERVAL_SECS);
            let Some(decision) = strategy_decision(&ctx.env, &address, &conditions, interval).await
            else {
                return ApiError::upstream("JEV preview unavailable").into_response();
            };
            ok(&json!({ "decision": decision }))
        }
        DecisionRequest::Prediction {
            address,
            direction,
            target_price,
            horizon_hours,
        } => {
            let address = match normalize_token_address(&address) {
                Ok(address) => address,
                Err(err) => return ApiError::unprocessable(err.to_string()).into_response(),
            };
            let direction = direction.trim().to_owned();
            if !matches!(direction.as_str(), "up" | "down") {
                return ApiError::unprocessable("direction must be up or down").into_response();
            }
            if !target_price.is_finite() || target_price <= 0.0 {
                return ApiError::unprocessable("target price must be positive").into_response();
            }
            let horizon = horizon_hours.unwrap_or(168);
            if !matches!(horizon, 24 | 168 | 720) {
                return ApiError::unprocessable("horizon must be 24, 168, or 720 hours")
                    .into_response();
            }
            let Some(decision) =
                prediction_decision(&ctx.env, &address, &direction, target_price, horizon).await
            else {
                return ApiError::upstream("JEV preview unavailable").into_response();
            };
            ok(&json!({ "decision": decision }))
        }
    }
}

pub async fn telegram_test(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    let links = db
        .query(
            "SELECT chat_id FROM telegram_links \
             WHERE user_id = $1 AND chat_id IS NOT NULL LIMIT 1",
            vec![json!(claims.sub)],
        )
        .await?;
    let Some(chat_id) = links
        .first()
        .and_then(|row| row.get("chat_id"))
        .and_then(Value::as_str)
        .map(str::to_owned)
    else {
        return ApiError::unprocessable("Link Telegram first.").into_response();
    };
    const SAMPLE_BONK: &str = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
    let check = enrich_token(&ctx.env, SAMPLE_BONK).await;
    let snapshot = check
        .as_ref()
        .map(|check| {
            let facts = &check.evidence;
            json!({
                "price": facts.price_usd,
                "change_24h": facts.change_24h,
                "liquidity_usd": facts.liquidity_usd,
                "top10_holder_pct": facts.top10_holder_pct,
            })
        })
        .unwrap_or_else(|| json!({}));
    let condition = RuleCondition {
        metric: "price".to_owned(),
        operator: "lte".to_owned(),
        value: 0.0000018,
    };
    let text = watch_rule_alert_html(
        &web_base_url(&ctx.env),
        SAMPLE_BONK,
        Some(&condition),
        &snapshot,
        check.as_ref(),
        true,
    );
    super::internal::send_message(&ctx.env, &chat_id, &text).await?;
    ok(&json!({ "ok": true }))
}

pub async fn telegram_link(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let token = ctx.env.secret("TELEGRAM_BOT_TOKEN")?.to_string();
    let request = Request::new(
        &format!("https://api.telegram.org/bot{token}/getMe"),
        Method::Get,
    )?;
    let mut response = Fetch::Request(request).send().await?;
    if !(200..300).contains(&response.status_code()) {
        return ApiError::upstream("telegram getMe failed").into_response();
    }
    let payload: Value = response.json().await?;
    let Some(username) = payload.pointer("/result/username").and_then(Value::as_str) else {
        return ApiError::upstream("telegram username missing").into_response();
    };
    let code = Uuid::new_v4().simple().to_string();
    let db = Db::from_env(&ctx.env)?;
    db.ensure_user(&claims.sub, claims.email.as_deref()).await?;
    db.query(
        "INSERT INTO telegram_links (user_id, code) VALUES ($1, $2) \
         ON CONFLICT (user_id) DO UPDATE SET code = EXCLUDED.code, chat_id = NULL, linked_at = NULL",
        vec![json!(claims.sub), json!(code)],
    )
    .await?;
    ok(&json!({
        "url": format!("https://t.me/{username}?start={code}"),
        "code": code,
    }))
}

const MAX_STRATEGY_TOKENS: usize = 6;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StrategyConfigRequest {
    name: String,
    addresses: Vec<String>,
    config: StrategyConfig,
    #[serde(default)]
    interval_secs: Option<u64>,
    #[serde(default)]
    telegram_enabled: Option<bool>,
    #[serde(default)]
    results: Option<Value>,
}

fn strategy_row(row: &Value) -> Value {
    json!({
        "id": row.get("id"),
        "name": row.get("name"),
        "addresses": row.get("addresses"),
        "config": row.get("config"),
        "intervalSecs": row.get("interval_secs"),
        "telegramEnabled": row.get("telegram_enabled"),
        "results": row.get("results"),
        "createdAt": row.get("created_at"),
    })
}

fn validate_strategy(
    body: &StrategyConfigRequest,
) -> std::result::Result<(String, Vec<String>, u64, String), ApiError> {
    if let Err(err) = body.config.validate() {
        return Err(ApiError::unprocessable(err.to_string()));
    }
    let name = body.name.trim();
    if name.is_empty() || name.chars().count() > 64 {
        return Err(ApiError::unprocessable("name must be 1..64 characters"));
    }
    if body.addresses.is_empty() || body.addresses.len() > MAX_STRATEGY_TOKENS {
        return Err(ApiError::unprocessable(format!(
            "addresses must contain 1..{MAX_STRATEGY_TOKENS} tokens"
        )));
    }
    let mut addresses = Vec::with_capacity(body.addresses.len());
    for address in &body.addresses {
        match normalize_token_address(address) {
            Ok(address) => {
                if !addresses.contains(&address) {
                    addresses.push(address);
                }
            }
            Err(err) => return Err(ApiError::unprocessable(err.to_string())),
        }
    }
    let interval = body
        .interval_secs
        .unwrap_or(300)
        .clamp(MIN_INTERVAL_SECS, MAX_INTERVAL_SECS);
    let results = body.results.clone().unwrap_or_else(|| json!([]));
    if !results.is_array() {
        return Err(ApiError::unprocessable("results must be an array"));
    }
    let results_json = serde_json::to_string(&results)
        .map_err(|err| ApiError::bad_request(format!("invalid results: {err}")))?;
    if results_json.len() > 32_768 {
        return Err(ApiError::unprocessable("results must be 32 KB or smaller"));
    }
    Ok((name.to_owned(), addresses, interval, results_json))
}

pub async fn add_strategy_config(mut req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let body: StrategyConfigRequest = match req.json().await {
        Ok(body) => body,
        Err(err) => {
            return ApiError::bad_request(format!("invalid JSON body: {err}")).into_response()
        }
    };
    let (name, addresses, interval, results_json) = match validate_strategy(&body) {
        Ok(validated) => validated,
        Err(error) => return error.into_response(),
    };
    let db = Db::from_env(&ctx.env)?;
    db.ensure_user(&claims.sub, claims.email.as_deref()).await?;
    let rows = db
        .query(
            "INSERT INTO strategy_configs              (user_id, name, addresses, config, interval_secs, telegram_enabled, results)              VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7::jsonb)              RETURNING id, name, addresses, config, interval_secs, telegram_enabled, results, created_at",
            vec![
                json!(claims.sub),
                json!(name),
                json!(serde_json::to_string(&addresses)?),
                json!(serde_json::to_string(&body.config)?),
                json!(interval as i64),
                json!(body.telegram_enabled.unwrap_or(true)),
                json!(results_json),
            ],
        )
        .await?;
    let Some(row) = rows.first() else {
        return ApiError::internal("insert returned no row").into_response();
    };
    Ok(Response::from_json(&json!({ "config": strategy_row(row) }))?.with_status(201))
}

pub async fn strategy_configs(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "SELECT id, name, addresses, config, interval_secs, telegram_enabled, results, created_at              FROM strategy_configs WHERE user_id = $1 ORDER BY created_at DESC",
            vec![json!(claims.sub)],
        )
        .await?;
    let configs: Vec<Value> = rows.iter().map(strategy_row).collect();
    ok(&json!({ "configs": configs }))
}

pub async fn delete_strategy_config(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    let claims = match claims(&req, &ctx.env).await {
        Ok(claims) => claims,
        Err(response) => return Ok(response),
    };
    let Some(id) = ctx.param("id").cloned() else {
        return ApiError::not_found("strategy not found").into_response();
    };
    if Uuid::parse_str(&id).is_err() {
        return ApiError::not_found("strategy not found").into_response();
    }
    let db = Db::from_env(&ctx.env)?;
    let rows = db
        .query(
            "DELETE FROM strategy_configs WHERE id = $1 AND user_id = $2 RETURNING id",
            vec![json!(id), json!(claims.sub)],
        )
        .await?;
    if rows.is_empty() {
        return ApiError::not_found("strategy not found").into_response();
    }
    ok(&json!({ "ok": true }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn condition(metric: &str, operator: &str, value: f64) -> RuleCondition {
        RuleCondition {
            metric: metric.to_owned(),
            operator: operator.to_owned(),
            value,
        }
    }

    #[test]
    fn maps_prediction_entry_fields() {
        let row = json!({
            "id": "p1",
            "address": "mint",
            "direction": "up",
            "target_price": 1.5,
            "entry_price": 1.1,
            "entry_at": "2026-12-14T15:00:00Z",
            "horizon_hours": 168,
            "note": null,
            "jev": null,
            "created_at": "2026-12-14T15:00:00Z"
        });
        let mapped = prediction_row(&row);
        assert_eq!(mapped["entryPrice"], 1.1);
        assert_eq!(mapped["entryAt"], "2026-12-14T15:00:00Z");
    }

    #[test]
    fn compiles_supported_conditions() {
        let rule = compile_rule(&condition("price", "lt", 0.5)).expect("rule");
        assert_eq!(rule, json!({ "<": [{ "var": "price" }, 0.5] }));
        let rule = compile_rule(&condition("top10_holder_pct", "gte", 40.0)).expect("rule");
        assert_eq!(rule, json!({ ">=": [{ "var": "top10_holder_pct" }, 40.0] }));
    }

    #[test]
    fn rejects_unknown_conditions() {
        assert!(compile_rule(&condition("market_cap", "lt", 1.0)).is_err());
        assert!(compile_rule(&condition("price", "equals", 1.0)).is_err());
        assert!(compile_rule(&condition("price", "lt", f64::NAN)).is_err());
        assert!(compile_rule(&condition("price", "lt", 0.0)).is_err());
        assert!(compile_rule(&condition("top10_holder_pct", "gte", 0.0000018)).is_err());
        assert!(compile_rule(&condition("top10_holder_pct", "gte", 40.0)).is_ok());
    }

    fn strategy_request() -> StrategyConfigRequest {
        StrategyConfigRequest {
            name: "Momentum".to_owned(),
            addresses: vec!["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263".to_owned()],
            config: StrategyConfig {
                name: "Momentum".to_owned(),
                signals: vec!["ema_cross".to_owned()],
                combine_mode: "AND".to_owned(),
                filters: vec![],
                min_reserve_usd: None,
            },
            interval_secs: Some(60),
            telegram_enabled: Some(true),
            results: Some(json!([])),
        }
    }

    #[test]
    fn validates_strategy_requests() {
        assert!(validate_strategy(&strategy_request()).is_ok());

        let mut body = strategy_request();
        body.name = " ".to_owned();
        assert!(validate_strategy(&body).is_err());

        let mut body = strategy_request();
        body.config.name = "x".repeat(65);
        assert!(validate_strategy(&body).is_err());

        let mut body = strategy_request();
        body.addresses = vec![];
        assert!(validate_strategy(&body).is_err());

        let mut body = strategy_request();
        body.addresses = vec!["not a mint".to_owned()];
        assert!(validate_strategy(&body).is_err());

        let mut body = strategy_request();
        body.addresses = vec!["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263".to_owned(); 7];
        assert!(validate_strategy(&body).is_err());

        let mut body = strategy_request();
        body.results = Some(json!({}));
        assert!(validate_strategy(&body).is_err());

        let mut body = strategy_request();
        body.results = Some(json!(["x".repeat(40_000)]));
        assert!(validate_strategy(&body).is_err());
    }

    #[test]
    fn maps_rows_to_the_web_shape() {
        let row = json!({
            "id": "1", "address": "mint", "label": null, "created_at": "2026-01-01T00:00:00Z"
        });
        assert_eq!(address_row(&row)["createdAt"], "2026-01-01T00:00:00Z");
        assert_eq!(address_row(&row)["label"], Value::Null);
    }
}
