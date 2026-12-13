use std::time::Duration;

use serde_json::json;
use thepasar_core::monitor::LastCheck;
use thepasar_core::{evaluate, MarketSnapshot, MonitorConfig, MonitorState, MonitorStatus};
use worker::wasm_bindgen::JsValue;
use worker::*;

use crate::coingecko::PriceClient;

const STATE_KEY: &str = "state";
const MONITORS_BINDING: &str = "PRICE_MONITORS";

#[durable_object]
pub struct PriceMonitor {
    state: State,
    env: Env,
}

impl DurableObject for PriceMonitor {
    fn new(state: State, env: Env) -> Self {
        Self { state, env }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let storage = self.state.storage();

        match req.method() {
            Method::Post => {
                let config: MonitorConfig = req.json().await?;
                if let Err(err) = config.validate() {
                    return Response::error(format!("invalid monitor config: {err}"), 422);
                }

                let state = MonitorState::new(config, Date::now().as_millis());
                storage.put(STATE_KEY, state.clone()).await?;
                storage.set_alarm(Duration::from_secs(1)).await?;
                Response::from_json(&state)
            }
            Method::Delete => {
                let Some(mut state) = storage.get::<MonitorState>(STATE_KEY).await? else {
                    return Response::error("monitor not found", 404);
                };

                state.status = MonitorStatus::Stopped;
                state.next_check_at = None;
                storage.delete_alarm().await?;
                storage.put(STATE_KEY, state.clone()).await?;
                Response::from_json(&state)
            }
            _ => match storage.get::<MonitorState>(STATE_KEY).await? {
                Some(state) => Response::from_json(&state),
                None => Response::error("monitor not found", 404),
            },
        }
    }

    async fn alarm(&self) -> Result<Response> {
        let storage = self.state.storage();
        let Some(mut state) = storage.get::<MonitorState>(STATE_KEY).await? else {
            return Response::empty();
        };

        if state.status != MonitorStatus::Running {
            return Response::empty();
        }

        let now = Date::now().as_millis();
        state.checks = state.checks.saturating_add(1);

        match self.check(&state.config).await {
            Ok((snapshot, matched)) => {
                state.last_error = None;

                if matched {
                    state.triggers = state.triggers.saturating_add(1);
                    if let Some(url) = &state.config.webhook_url {
                        if let Err(err) =
                            send_webhook(&self.env, url, &state.config, &snapshot).await
                        {
                            state.last_error = Some(format!("webhook: {err}"));
                        }
                    }
                }

                state.last_check = Some(LastCheck {
                    checked_at: now,
                    snapshot,
                    matched,
                });
            }
            Err(err) => {
                state.last_error = Some(err.to_string());
            }
        }

        let exhausted = state
            .config
            .max_checks
            .is_some_and(|max| state.checks >= max);
        let expired = state
            .config
            .expires_at
            .is_some_and(|expires_at| now >= expires_at);

        if exhausted || expired {
            state.status = MonitorStatus::Completed;
            state.next_check_at = None;
            storage.delete_alarm().await?;
        } else {
            let interval = state.config.interval_secs;
            state.next_check_at = Some(now.saturating_add(interval.saturating_mul(1_000)));
            storage.set_alarm(Duration::from_secs(interval)).await?;
        }

        storage.put(STATE_KEY, state).await?;
        Response::empty()
    }
}

impl PriceMonitor {
    async fn check(&self, config: &MonitorConfig) -> Result<(MarketSnapshot, bool)> {
        let snapshot = PriceClient::from_env(&self.env)
            .fetch_snapshot(&config.asset, &config.currency)
            .await?;
        let matched = evaluate(&config.rule, &snapshot.to_value())
            .map_err(|err| Error::RustError(err.to_string()))?;
        Ok((snapshot, matched))
    }
}

async fn send_webhook(
    env: &Env,
    url: &str,
    config: &MonitorConfig,
    snapshot: &MarketSnapshot,
) -> Result<()> {
    let payload = json!({
        "monitor_id": config.id,
        "asset": config.asset,
        "currency": config.currency,
        "rule": config.rule,
        "snapshot": snapshot,
    });
    let body = serde_json::to_string(&payload)?;

    let headers = Headers::new();
    headers.set("content-type", "application/json")?;
    if let Ok(secret) = env.secret("INTERNAL_SECRET") {
        let secret = secret.to_string();
        if !secret.is_empty() {
            headers.set("x-internal-secret", &secret)?;
        }
    }

    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(JsValue::from_str(&body)));

    let request = Request::new_with_init(url, &init)?;
    let mut response = Fetch::Request(request).send().await?;
    let status = response.status_code();

    if (200..300).contains(&status) {
        Ok(())
    } else {
        let text = response.text().await.unwrap_or_default();
        Err(Error::RustError(format!(
            "webhook returned HTTP {status}: {text}"
        )))
    }
}

fn stub(env: &Env, id: &str) -> Result<Stub> {
    let namespace = env.durable_object(MONITORS_BINDING)?;
    let object_id = namespace.id_from_name(id)?;
    object_id.get_stub()
}

pub async fn start(env: &Env, config: &MonitorConfig) -> Result<MonitorState> {
    let body = serde_json::to_string(config)?;

    let headers = Headers::new();
    headers.set("content-type", "application/json")?;

    let mut init = RequestInit::new();
    init.with_method(Method::Post)
        .with_headers(headers)
        .with_body(Some(JsValue::from_str(&body)));

    let request = Request::new_with_init(&format!("https://monitor/{}/init", config.id), &init)?;
    let mut response = stub(env, &config.id)?.fetch_with_request(request).await?;

    let status = response.status_code();
    if !(200..300).contains(&status) {
        let text = response.text().await.unwrap_or_default();
        return Err(Error::RustError(format!(
            "monitor Durable Object returned HTTP {status}: {text}"
        )));
    }

    response.json().await
}

pub async fn get(env: &Env, id: &str) -> Result<Option<MonitorState>> {
    let mut response = stub(env, id)?
        .fetch_with_str(&format!("https://monitor/{id}"))
        .await?;

    match response.status_code() {
        200 => Ok(Some(response.json().await?)),
        404 => Ok(None),
        status => {
            let text = response.text().await.unwrap_or_default();
            Err(Error::RustError(format!(
                "monitor Durable Object returned HTTP {status}: {text}"
            )))
        }
    }
}

pub async fn stop(env: &Env, id: &str) -> Result<Option<MonitorState>> {
    let mut init = RequestInit::new();
    init.with_method(Method::Delete);

    let request = Request::new_with_init(&format!("https://monitor/{id}"), &init)?;
    let mut response = stub(env, id)?.fetch_with_request(request).await?;

    match response.status_code() {
        200 => Ok(Some(response.json().await?)),
        404 => Ok(None),
        status => {
            let text = response.text().await.unwrap_or_default();
            Err(Error::RustError(format!(
                "monitor Durable Object returned HTTP {status}: {text}"
            )))
        }
    }
}
