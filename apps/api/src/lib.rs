//! Cloudflare Worker API for ThePasar price rules.
//!
//! Orchestration uses a Durable Object with alarms instead of Cloudflare
//! Workflows: workers-rs does not expose a `WorkflowEntrypoint` export yet
//! (cloudflare/workers-rs#663, #918), while alarms give the same "sleep
//! without burning compute" property with first-class Rust support.

mod api;
mod coingecko;
mod monitor;

use worker::*;

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let allowed_origin = env
        .var("ALLOWED_ORIGIN")
        .map(|value| value.to_string())
        .unwrap_or_else(|_| "*".to_owned());

    if req.method() == Method::Options {
        return api::preflight(&allowed_origin);
    }

    let mut response = Router::new()
        .get_async("/health", api::health)
        .post_async("/api/evaluate", api::evaluate_rule)
        .post_async("/api/price/evaluate", api::evaluate_price)
        .post_async("/api/monitors", api::create_monitor)
        .get_async("/api/monitors/:id", api::get_monitor)
        .delete_async("/api/monitors/:id", api::delete_monitor)
        .run(req, env)
        .await?;

    api::apply_cors(&mut response, &allowed_origin)?;
    Ok(response)
}
