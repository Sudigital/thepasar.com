//! Cloudflare Worker API for ThePasar price rules.
//!
//! Orchestration uses a Durable Object with alarms instead of Cloudflare
//! Workflows: workers-rs does not expose a `WorkflowEntrypoint` export yet
//! (cloudflare/workers-rs#663, #918), while alarms give the same "sleep
//! without burning compute" property with first-class Rust support.
//!
//! All public routes live under `/v1`; the version folder owns the handlers.

mod coingecko;
mod jev;
mod monitor;
mod strategy_monitor;
mod v1;

use serde_json::json;
use worker::*;

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let allowed_origin = env
        .var("ALLOWED_ORIGIN")
        .map(|value| value.to_string())
        .unwrap_or_else(|_| "*".to_owned());

    if req.method() == Method::Options {
        return v1::preflight(&allowed_origin);
    }

    let result = Router::new()
        .get_async("/health", v1::health)
        .get_async("/v1/health", v1::health)
        .post_async("/v1/evaluate", v1::evaluate_rule)
        .post_async("/v1/price/evaluate", v1::evaluate_price)
        .post_async("/v1/scan", v1::scan)
        .post_async("/v1/history", v1::history)
        .post_async("/v1/demo/history", v1::demo_history)
        .get_async("/v1/tokens/:address/insights", v1::insights)
        .get_async("/v1/demo/insights/:address", v1::demo_insights)
        .get_async("/v1/explorer/trending", v1::explorer_trending)
        .get_async("/v1/explorer/search", v1::explorer_search)
        .get_async("/v1/recommendations", v1::recommendations)
        .post_async("/v1/chart-brief", v1::chart_brief)
        .get_async("/v1/me", v1::consumer::me)
        .get_async("/v1/addresses", v1::consumer::addresses)
        .post_async("/v1/addresses", v1::consumer::add_address)
        .delete_async("/v1/addresses/:id", v1::consumer::delete_address)
        .get_async("/v1/rules", v1::consumer::rules)
        .post_async("/v1/rules", v1::consumer::add_rule)
        .put_async("/v1/rules/:id", v1::consumer::update_rule)
        .delete_async("/v1/rules/:id", v1::consumer::delete_rule)
        .get_async("/v1/signals", v1::consumer::signals)
        .get_async("/v1/predictions", v1::consumer::predictions)
        .post_async("/v1/predictions", v1::consumer::add_prediction)
        .delete_async("/v1/predictions/:id", v1::consumer::delete_prediction)
        .post_async("/v1/decisions", v1::consumer::preview)
        .post_async("/v1/telegram/link", v1::consumer::telegram_link)
        .post_async("/v1/telegram/test", v1::consumer::telegram_test)
        .get_async("/v1/strategy-configs", v1::consumer::strategy_configs)
        .post_async("/v1/strategy-configs", v1::consumer::add_strategy_config)
        .delete_async(
            "/v1/strategy-configs/:id",
            v1::consumer::delete_strategy_config,
        )
        .post_async("/v1/internal/signals", v1::internal::signal)
        .post_async("/v1/hooks/telegram", v1::internal::telegram)
        .post_async("/v1/monitors", v1::create_monitor)
        .get_async("/v1/monitors/:id", v1::get_monitor)
        .delete_async("/v1/monitors/:id", v1::delete_monitor)
        .run(req, env)
        .await;

    let mut response = match result {
        Ok(response) => response,
        Err(err) => {
            console_error!("request failed: {err}");
            Response::from_json(&json!({ "error": "internal error" }))?.with_status(500)
        }
    };

    v1::apply_cors(&mut response, &allowed_origin)?;
    Ok(response)
}

#[event(scheduled)]
pub async fn scheduled(_event: ScheduledEvent, env: Env, _ctx: ScheduleContext) {
    if let Err(err) = strategy_monitor::run(&env).await {
        console_error!("strategy cron failed: {err}");
    }
}
