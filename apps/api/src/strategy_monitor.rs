//! Five-minute cron monitor for saved JSON strategies.
//!
//! Reads due `strategy_configs`, evaluates the latest 1h candles per token with
//! the shared Rust signal/filter engine, and sends Telegram alerts only on
//! position transitions (entry, exit, stop).

use std::collections::HashMap;

use serde_json::{json, Value};
use thepasar_core::strategy::{
    closed_candles, evaluate_latest, next_action, ExitReason, StrategyAction, StrategyConfig,
    StrategyContext,
};
use thepasar_core::SafetyCheck;
use worker::*;

use crate::coingecko::PriceClient;
use crate::v1::alerts::{
    cached_enrichment, strategy_entry_alert_html, strategy_exit_alert_html, web_base_url,
};
use crate::v1::db::Db;
use crate::v1::internal::send_message;

const HISTORY_LIMIT: u32 = 168;
const CANDLE_SECS: u64 = 3_600;

pub async fn run(env: &Env) -> Result<()> {
    let db = Db::from_env(env)?;
    let rows = db
        .query(
            "SELECT id, user_id, name, addresses, config, telegram_enabled \
             FROM strategy_configs \
             WHERE last_checked_at IS NULL \
                OR last_checked_at <= now() - make_interval(secs => interval_secs) \
             ORDER BY last_checked_at NULLS FIRST \
             LIMIT 20",
            vec![],
        )
        .await?;

    for row in &rows {
        let Some(id) = row.get("id").and_then(Value::as_str) else {
            continue;
        };
        if let Err(err) = check_one(env, &db, row).await {
            console_error!("strategy {id} check failed: {err}");
        }
    }
    Ok(())
}

async fn check_one(env: &Env, db: &Db, row: &Value) -> Result<()> {
    let id = row.get("id").and_then(Value::as_str).unwrap_or_default();
    let user_id = row
        .get("user_id")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let name = row
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("Strategy");
    let telegram_enabled = row
        .get("telegram_enabled")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let addresses: Vec<String> = row
        .get("addresses")
        .and_then(Value::as_array)
        .map(|values| {
            values
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default();
    let config: StrategyConfig =
        serde_json::from_value(row.get("config").cloned().unwrap_or_default())
            .map_err(|err| Error::RustError(format!("invalid strategy config: {err}")))?;
    config
        .validate()
        .map_err(|err| Error::RustError(format!("invalid strategy config: {err}")))?;

    let mut enrichment_cache: HashMap<String, Option<SafetyCheck>> = HashMap::new();

    // Claim the row before doing any network work so overlapping cron runs cannot
    // evaluate (and alert on) the same strategy twice.
    let claimed = db
        .query(
            "UPDATE strategy_configs SET last_checked_at = now() WHERE id = $1 \
             AND (last_checked_at IS NULL OR last_checked_at <= now() - make_interval(secs => interval_secs)) \
             RETURNING id",
            vec![json!(id)],
        )
        .await?;
    if claimed.is_empty() {
        return Ok(());
    }

    let chat_id = db
        .query(
            "SELECT chat_id FROM telegram_links WHERE user_id = $1 AND chat_id IS NOT NULL LIMIT 1",
            vec![json!(user_id)],
        )
        .await?
        .first()
        .and_then(|value| value.get("chat_id"))
        .and_then(Value::as_str)
        .map(str::to_owned);

    let client = PriceClient::from_env(env);
    for address in &addresses {
        let now = Date::now().as_millis() / 1_000;
        let history = match client
            .fetch_token_history(address, "hour", HISTORY_LIMIT)
            .await
        {
            Ok(history) => history,
            Err(err) => {
                console_warn!("strategy {id} history for {address} failed: {err}");
                continue;
            }
        };
        // CoinGecko returns the still-open bucket as the last point. Trading a
        // partial candle makes volume filters reject entries the backtest takes.
        let points = closed_candles(&history.points, CANDLE_SECS, now);
        let liquidity_skipped = config
            .filters
            .iter()
            .any(|filter| filter == "min_liquidity")
            && history.reserve_usd.is_none();
        if liquidity_skipped {
            console_warn!("strategy {id} {address}: liquidity filter skipped (no pool reserve)");
        }
        let context = StrategyContext {
            reserve_usd: history.reserve_usd,
            pool_age_hours: history.pool_age_hours,
            recent_buy_ratio: history.recent_buy_ratio,
        };
        let Some(evaluation) = evaluate_latest(&config, points, context) else {
            continue;
        };

        let current = db
            .query(
                "SELECT in_position, entry_price, stop_price FROM strategy_states \
                 WHERE strategy_id = $1 AND address = $2",
                vec![json!(id), json!(address)],
            )
            .await?;
        let current = current.first();
        let in_position = current
            .and_then(|value| value.get("in_position"))
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let entry_price = current
            .and_then(|value| value.get("entry_price"))
            .and_then(Value::as_f64);
        let stop_price = current
            .and_then(|value| value.get("stop_price"))
            .and_then(Value::as_f64);
        let uses_atr = config.filters.iter().any(|filter| filter == "atr_stop");

        match next_action(in_position, entry_price, stop_price, &evaluation, uses_atr) {
            StrategyAction::Enter { price, stop } => {
                let rows = db
                    .query(
                        "INSERT INTO strategy_states \
                         (strategy_id, address, in_position, entry_price, entry_at, stop_price, last_signal, last_checked_at, updated_at) \
                         VALUES ($1, $2, true, $3, now(), $4, $5, now(), now()) \
                         ON CONFLICT (strategy_id, address) DO UPDATE SET \
                         in_position = true, entry_price = EXCLUDED.entry_price, entry_at = now(), \
                         stop_price = EXCLUDED.stop_price, last_signal = EXCLUDED.last_signal, \
                         last_checked_at = now(), updated_at = now() \
                         WHERE strategy_states.in_position = false \
                         RETURNING strategy_id",
                        vec![
                            json!(id),
                            json!(address),
                            json!(price),
                            json!(stop),
                            json!(evaluation.signal),
                        ],
                    )
                    .await?;
                if rows.is_empty() {
                    continue;
                }
                if telegram_enabled {
                    if let Some(chat) = &chat_id {
                        let filter_note = if liquidity_skipped {
                            " (liquidity filter skipped: no pool reserve)"
                        } else {
                            ""
                        };
                        let check = cached_enrichment(env, &mut enrichment_cache, address).await;
                        let text =
                            strategy_entry_alert_html(&crate::v1::alerts::StrategyEntryAlert {
                                web_base_url: &web_base_url(env),
                                name,
                                address,
                                price,
                                signals: &config.signals,
                                filters: &config.filters,
                                filter_note,
                                check: check.as_ref(),
                            });
                        if let Err(err) = send_message(env, chat, &text).await {
                            console_error!("strategy {id} entry telegram failed: {err}");
                        }
                    }
                }
            }
            StrategyAction::Exit {
                price,
                reason,
                return_pct,
                signal,
            } => {
                let rows = db
                    .query(
                        "UPDATE strategy_states SET in_position = false, entry_price = NULL, \
                         entry_at = NULL, stop_price = NULL, last_signal = $3, \
                         last_checked_at = now(), updated_at = now() \
                         WHERE strategy_id = $1 AND address = $2 AND in_position = true \
                         RETURNING strategy_id",
                        vec![json!(id), json!(address), json!(signal)],
                    )
                    .await?;
                if rows.is_empty() {
                    continue;
                }
                if telegram_enabled {
                    if let Some(chat) = &chat_id {
                        let reason = match reason {
                            ExitReason::Stop => "ATR stop",
                            ExitReason::Signal => "signal cleared",
                        };
                        let check = cached_enrichment(env, &mut enrichment_cache, address).await;
                        let text = strategy_exit_alert_html(
                            &web_base_url(env),
                            name,
                            address,
                            price,
                            reason,
                            return_pct,
                            check.as_ref(),
                        );
                        if let Err(err) = send_message(env, chat, &text).await {
                            console_error!("strategy {id} exit telegram failed: {err}");
                        }
                    }
                }
            }
            StrategyAction::Hold { signal } => {
                let trailing_stop = if uses_atr {
                    evaluation.atr.map(|atr| evaluation.close - atr * 2.0)
                } else {
                    None
                };
                db.query(
                    "UPDATE strategy_states SET last_signal = $3, \
                     stop_price = GREATEST(stop_price, $4), last_checked_at = now(), \
                     updated_at = now() \
                     WHERE strategy_id = $1 AND address = $2 AND in_position = true",
                    vec![
                        json!(id),
                        json!(address),
                        json!(signal),
                        json!(trailing_stop),
                    ],
                )
                .await?;
            }
            StrategyAction::Wait { signal } => {
                db.query(
                    "INSERT INTO strategy_states \
                     (strategy_id, address, in_position, last_signal, last_checked_at, updated_at) \
                     VALUES ($1, $2, false, $3, now(), now()) \
                     ON CONFLICT (strategy_id, address) DO UPDATE SET \
                     last_signal = EXCLUDED.last_signal, last_checked_at = now(), updated_at = now() \
                     WHERE strategy_states.in_position = false",
                    vec![json!(id), json!(address), json!(signal)],
                )
                .await?;
            }
        }
    }
    Ok(())
}
