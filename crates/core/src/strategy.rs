//! Deterministic signal/filter engine shared by the live monitor and tests.
//!
//! Mirrors the browser backtest (`apps/web/src/lib/backtest.ts`): EMA 12/26,
//! triple EMA 8/21/55, MACD histogram, RSI 14, Stochastic RSI, Bollinger
//! breakout/bounce, cumulative VWAP, MFI 14, Parabolic SAR, ADX, volume-spike,
//! buy-pressure, min-liquidity, pool-age, and ATR trailing-stop guardrails.

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::history::HistoryPoint;

pub const SIGNAL_IDS: [&str; 10] = [
    "ema_cross",
    "triple_ema",
    "macd_hist",
    "rsi_reversion",
    "stoch_rsi",
    "bb_breakout",
    "bb_bounce",
    "vwap_reclaim",
    "mfi_flow",
    "psar_flip",
];
pub const FILTER_IDS: [&str; 6] = [
    "min_liquidity",
    "pool_age",
    "adx_trend",
    "volume_spike",
    "buy_pressure",
    "atr_stop",
];
pub const WARMUP: usize = 60;

pub const MIN_RESERVE_USD: f64 = 50_000.0;
pub const MIN_POOL_AGE_HOURS: f64 = 24.0;
pub const MIN_ADX: f64 = 25.0;
pub const MIN_BUY_RATIO: f64 = 0.55;
pub const VOLUME_SPIKE_MULTIPLE: f64 = 1.5;

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StrategyConfig {
    pub name: String,
    pub signals: Vec<String>,
    pub combine_mode: String,
    #[serde(default)]
    pub filters: Vec<String>,
    #[serde(default)]
    pub min_reserve_usd: Option<f64>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct StrategyContext {
    pub reserve_usd: Option<f64>,
    pub pool_age_hours: Option<f64>,
    pub recent_buy_ratio: Option<f64>,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum StrategyError {
    #[error("name must be a non-empty string of at most 64 characters")]
    InvalidName,
    #[error("signals must include at least one of: {}", SIGNAL_IDS.join(", "))]
    InvalidSignals,
    #[error("filters may only include: {}", FILTER_IDS.join(", "))]
    InvalidFilters,
    #[error("combineMode must be AND or OR")]
    InvalidCombineMode,
    #[error("minReserveUsd must be a non-negative number")]
    InvalidMinReserve,
}

impl StrategyConfig {
    pub fn validate(&self) -> Result<(), StrategyError> {
        if self.name.trim().is_empty() || self.name.chars().count() > 64 {
            return Err(StrategyError::InvalidName);
        }
        if self.signals.is_empty()
            || self
                .signals
                .iter()
                .any(|signal| !SIGNAL_IDS.contains(&signal.as_str()))
        {
            return Err(StrategyError::InvalidSignals);
        }
        if self
            .filters
            .iter()
            .any(|filter| !FILTER_IDS.contains(&filter.as_str()))
        {
            return Err(StrategyError::InvalidFilters);
        }
        if self.combine_mode != "AND" && self.combine_mode != "OR" {
            return Err(StrategyError::InvalidCombineMode);
        }
        if self
            .min_reserve_usd
            .is_some_and(|value| !value.is_finite() || value < 0.0)
        {
            return Err(StrategyError::InvalidMinReserve);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct StrategyEvaluation {
    /// Signal and filters are true: an entry is allowed.
    pub entry: bool,
    /// Any selected signal wants a long position.
    pub signal: bool,
    /// Any selected signal wants to exit.
    pub exit_signal: bool,
    /// Filters pass at the latest candle.
    pub filters_pass: bool,
    pub close: f64,
    pub open: f64,
    pub low: f64,
    pub atr: Option<f64>,
    pub rsi: Option<f64>,
    pub macd_hist: Option<f64>,
    pub bb_lower: Option<f64>,
    pub bb_middle: Option<f64>,
    pub bb_upper: Option<f64>,
    pub vwap: Option<f64>,
    pub adx: Option<f64>,
}

/// Round-trip fee used by both the browser backtest and the live alert text.
pub const FEE_PCT: f64 = 0.2;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExitReason {
    Stop,
    Signal,
}

#[derive(Debug, Clone, PartialEq)]
pub enum StrategyAction {
    Enter {
        price: f64,
        stop: Option<f64>,
    },
    Exit {
        price: f64,
        reason: ExitReason,
        return_pct: Option<f64>,
        signal: bool,
    },
    Hold {
        signal: bool,
    },
    Wait {
        signal: bool,
    },
}

/// Return only candles whose bucket has closed at `now`.
pub fn closed_candles(points: &[HistoryPoint], interval_secs: u64, now: u64) -> &[HistoryPoint] {
    match points.last() {
        Some(last) if last.time.saturating_add(interval_secs) > now => &points[..points.len() - 1],
        _ => points,
    }
}

/// Decide the next position transition from the latest closed candle.
pub fn next_action(
    in_position: bool,
    entry_price: Option<f64>,
    stop_price: Option<f64>,
    evaluation: &StrategyEvaluation,
    uses_atr: bool,
) -> StrategyAction {
    if in_position {
        let stop_hit = stop_price.is_some_and(|stop| evaluation.close < stop);
        if stop_hit || evaluation.exit_signal {
            let price = if stop_hit {
                stop_price.unwrap_or(evaluation.close)
            } else {
                evaluation.close
            };
            let reason = if stop_hit {
                ExitReason::Stop
            } else {
                ExitReason::Signal
            };
            let return_pct = entry_price
                .filter(|entry| *entry > 0.0)
                .map(|entry| (price / entry - 1.0) * 100.0 - FEE_PCT);
            StrategyAction::Exit {
                price,
                reason,
                return_pct,
                signal: evaluation.signal,
            }
        } else {
            StrategyAction::Hold {
                signal: evaluation.signal,
            }
        }
    } else if evaluation.entry {
        let stop = if uses_atr {
            evaluation.atr.map(|atr| evaluation.close - atr * 2.0)
        } else {
            None
        };
        StrategyAction::Enter {
            price: evaluation.close,
            stop,
        }
    } else {
        StrategyAction::Wait {
            signal: evaluation.signal,
        }
    }
}

/// Evaluate the latest candle. Missing pool metadata skips that filter, matching
/// the browser backtest note.
pub fn evaluate_latest(
    config: &StrategyConfig,
    points: &[HistoryPoint],
    context: StrategyContext,
) -> Option<StrategyEvaluation> {
    if points.len() <= WARMUP {
        return None;
    }
    let closes: Vec<f64> = points.iter().map(|point| point.close).collect();
    let opens: Vec<f64> = points
        .iter()
        .map(|point| point.open.unwrap_or(point.close))
        .collect();
    let highs: Vec<f64> = points
        .iter()
        .map(|point| point.high.unwrap_or(point.close))
        .collect();
    let lows: Vec<f64> = points
        .iter()
        .map(|point| point.low.unwrap_or(point.close))
        .collect();
    let volumes: Vec<f64> = points
        .iter()
        .map(|point| point.volume.unwrap_or(0.0))
        .collect();

    let ema8 = ema(&closes, 8);
    let ema12 = ema(&closes, 12);
    let ema21 = ema(&closes, 21);
    let ema26 = ema(&closes, 26);
    let ema55 = ema(&closes, 55);
    let macd_hist = macd_histogram(&closes);
    let rsi = rsi(&closes, 14);
    let (stoch_k, stoch_d) = stochastic_rsi(&closes, 14, 14, 3, 3);
    let bands = bollinger(&closes, 20, 2.0);
    let atr = atr(&highs, &lows, &closes, 14);
    let vwap = vwap(&highs, &lows, &closes, &volumes);
    let mfi = mfi(&highs, &lows, &closes, &volumes, 14);
    let psar = psar(&highs, &lows, 0.02, 0.2);
    let adx = adx(&highs, &lows, &closes, 14);
    let avg_volume = rolling_average(&volumes, 20);

    let index = points.len() - 1;
    let previous = index - 1;
    let close = closes[index];
    let has = |id: &str| config.signals.iter().any(|signal| signal == id);
    let filter_has = |id: &str| config.filters.iter().any(|filter| filter == id);

    let mut buys = Vec::new();
    let mut sells = Vec::new();
    if has("ema_cross") {
        buys.push(matches!((ema12[index], ema26[index]), (Some(fast), Some(slow)) if fast > slow));
        sells.push(matches!((ema12[index], ema26[index]), (Some(fast), Some(slow)) if fast < slow));
    }
    if has("triple_ema") {
        buys.push(matches!(
            (ema8[index], ema21[index], ema55[index]),
            (Some(fast), Some(mid), Some(slow)) if fast > mid && mid > slow
        ));
        sells.push(matches!(
            (ema8[index], ema21[index]),
            (Some(fast), Some(mid)) if fast < mid
        ));
    }
    if has("macd_hist") {
        buys.push(macd_hist[index].is_some_and(|value| value > 0.0));
        sells.push(macd_hist[index].is_some_and(|value| value < 0.0));
    }
    if has("rsi_reversion") {
        buys.push(rsi[index].is_some_and(|value| value < 30.0));
        sells.push(rsi[index].is_some_and(|value| value > 70.0));
    }
    if has("stoch_rsi") {
        buys.push(matches!(
            (stoch_k[previous], stoch_d[previous], stoch_k[index], stoch_d[index]),
            (Some(prev_k), _, Some(now_k), Some(now_d)) if prev_k < 20.0 && now_k > now_d
        ));
        sells.push(matches!(
            (stoch_k[index], stoch_d[index]),
            (Some(now_k), Some(now_d)) if now_k > 80.0 && now_k < now_d
        ));
    }
    if has("bb_breakout") {
        buys.push(matches!(
            bands[index],
            Some(band) if close > band.upper
        ));
        sells.push(matches!(
            bands[index],
            Some(band) if close < band.middle
        ));
    }
    if has("bb_bounce") {
        buys.push(matches!(
            (bands[previous], bands[index]),
            (Some(prev), Some(now)) if closes[previous] < prev.lower && close >= now.lower
        ));
        sells.push(matches!(
            bands[index],
            Some(band) if close >= band.upper
        ));
    }
    if has("vwap_reclaim") {
        buys.push(vwap[index].is_some_and(|value| close > value));
        sells.push(vwap[index].is_some_and(|value| close < value));
    }
    if has("mfi_flow") {
        buys.push(mfi[index].is_some_and(|value| value < 25.0));
        sells.push(mfi[index].is_some_and(|value| value > 80.0));
    }
    if has("psar_flip") {
        buys.push(psar[index].is_some_and(|value| value < lows[index]));
        sells.push(psar[index].is_some_and(|value| value > highs[index]));
    }
    if buys.is_empty() {
        return None;
    }
    let signal = if config.combine_mode == "AND" {
        buys.iter().all(|value| *value)
    } else {
        buys.iter().any(|value| *value)
    };
    let exit_signal = sells.iter().any(|value| *value);

    let mut filters_pass = true;
    if filter_has("min_liquidity") {
        if let (Some(reserve), Some(minimum)) = (context.reserve_usd, config.min_reserve_usd) {
            if reserve < minimum {
                filters_pass = false;
            }
        }
    }
    if filters_pass
        && filter_has("pool_age")
        && context
            .pool_age_hours
            .is_some_and(|hours| hours < MIN_POOL_AGE_HOURS)
    {
        filters_pass = false;
    }
    if filters_pass && filter_has("adx_trend") && !adx[index].is_some_and(|value| value > MIN_ADX) {
        filters_pass = false;
    }
    if filters_pass && filter_has("volume_spike") {
        let average = avg_volume[index].unwrap_or(0.0);
        if !(average > 0.0 && volumes[index] > average * VOLUME_SPIKE_MULTIPLE) {
            filters_pass = false;
        }
    }
    if filters_pass && filter_has("buy_pressure") {
        match context.recent_buy_ratio {
            Some(ratio) if ratio < MIN_BUY_RATIO => filters_pass = false,
            Some(_) => {}
            None => {
                let average = avg_volume[index].unwrap_or(0.0);
                if !(close > opens[index] && volumes[index] >= average) {
                    filters_pass = false;
                }
            }
        }
    }

    let band = bands[index];
    Some(StrategyEvaluation {
        entry: signal && filters_pass,
        signal,
        exit_signal,
        filters_pass,
        close,
        open: opens[index],
        low: lows[index],
        atr: atr[index],
        rsi: rsi[index],
        macd_hist: macd_hist[index],
        bb_lower: band.map(|value| value.lower),
        bb_middle: band.map(|value| value.middle),
        bb_upper: band.map(|value| value.upper),
        vwap: vwap[index],
        adx: adx[index],
    })
}

fn ema(values: &[f64], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; values.len()];
    if period == 0 || values.len() < period {
        return out;
    }
    let multiplier = 2.0 / (period as f64 + 1.0);
    let mut previous = values[..period].iter().sum::<f64>() / period as f64;
    out[period - 1] = Some(previous);
    for (index, value) in values.iter().enumerate().skip(period) {
        previous = (value - previous) * multiplier + previous;
        out[index] = Some(previous);
    }
    out
}

fn macd_histogram(values: &[f64]) -> Vec<Option<f64>> {
    let fast = ema(values, 12);
    let slow = ema(values, 26);
    let mut line = vec![None; values.len()];
    for index in 0..values.len() {
        if let (Some(fast), Some(slow)) = (fast[index], slow[index]) {
            line[index] = Some(fast - slow);
        }
    }
    let start = line.iter().position(Option::is_some);
    let Some(start) = start else {
        return vec![None; values.len()];
    };
    let line_values: Vec<f64> = line[start..].iter().filter_map(|value| *value).collect();
    let signal = ema(&line_values, 9);
    let mut out = vec![None; values.len()];
    for (offset, value) in line[start..].iter().enumerate() {
        if let (Some(line), Some(signal)) = (value, signal[offset]) {
            out[start + offset] = Some(line - signal);
        }
    }
    out
}

fn rsi(values: &[f64], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; values.len()];
    if values.len() <= period {
        return out;
    }
    let mut gains = 0.0;
    let mut losses = 0.0;
    for index in 1..=period {
        let change = values[index] - values[index - 1];
        if change >= 0.0 {
            gains += change;
        } else {
            losses -= change;
        }
    }
    let mut avg_gain = gains / period as f64;
    let mut avg_loss = losses / period as f64;
    out[period] = Some(rsi_value(avg_gain, avg_loss));
    for index in (period + 1)..values.len() {
        let change = values[index] - values[index - 1];
        let gain = change.max(0.0);
        let loss = (-change).max(0.0);
        avg_gain = (avg_gain * (period as f64 - 1.0) + gain) / period as f64;
        avg_loss = (avg_loss * (period as f64 - 1.0) + loss) / period as f64;
        out[index] = Some(rsi_value(avg_gain, avg_loss));
    }
    out
}

fn rsi_value(avg_gain: f64, avg_loss: f64) -> f64 {
    let value = if avg_loss == 0.0 {
        100.0
    } else {
        100.0 - 100.0 / (1.0 + avg_gain / avg_loss)
    };
    // technicalindicators rounds RSI to two decimals before comparing to 30.
    (value * 100.0).round() / 100.0
}

fn sma_option(values: &[Option<f64>], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; values.len()];
    if period == 0 || values.len() < period {
        return out;
    }
    for index in (period - 1)..values.len() {
        let window = &values[index + 1 - period..=index];
        if window.iter().all(Option::is_some) {
            out[index] =
                Some(window.iter().filter_map(|value| *value).sum::<f64>() / period as f64);
        }
    }
    out
}

/// Returns `(k, d)` aligned to the close series, matching technicalindicators:
/// `k` is the Stochastic signal line of RSI and `d` is its SMA.
fn stochastic_rsi(
    closes: &[f64],
    rsi_period: usize,
    stochastic_period: usize,
    k_period: usize,
    d_period: usize,
) -> (Vec<Option<f64>>, Vec<Option<f64>>) {
    let rsi_full = rsi(closes, rsi_period);
    let compact: Vec<(usize, f64)> = rsi_full
        .iter()
        .enumerate()
        .filter_map(|(index, value)| value.map(|value| (index, value)))
        .collect();
    let mut raw_k = vec![None; compact.len()];
    if compact.len() >= stochastic_period {
        for index in (stochastic_period - 1)..compact.len() {
            let window = &compact[index + 1 - stochastic_period..=index];
            let min = window
                .iter()
                .map(|(_, value)| *value)
                .fold(f64::INFINITY, f64::min);
            let max = window
                .iter()
                .map(|(_, value)| *value)
                .fold(f64::NEG_INFINITY, f64::max);
            if max > min {
                raw_k[index] = Some((compact[index].1 - min) / (max - min) * 100.0);
            }
        }
    }
    let k_line = sma_option(&raw_k, k_period);
    let d_line = sma_option(&k_line, d_period);

    let mut k = vec![None; closes.len()];
    let mut d = vec![None; closes.len()];
    for (offset, (index, _)) in compact.iter().enumerate() {
        k[*index] = k_line[offset];
        d[*index] = d_line[offset];
    }
    (k, d)
}

#[derive(Clone, Copy)]
struct Bollinger {
    middle: f64,
    upper: f64,
    lower: f64,
}

fn bollinger(values: &[f64], period: usize, deviation: f64) -> Vec<Option<Bollinger>> {
    let mut out = vec![None; values.len()];
    if values.len() < period {
        return out;
    }
    for index in (period - 1)..values.len() {
        let window = &values[index + 1 - period..=index];
        let mean = window.iter().sum::<f64>() / period as f64;
        let variance = window
            .iter()
            .map(|value| (value - mean).powi(2))
            .sum::<f64>()
            / period as f64;
        let width = deviation * variance.sqrt();
        out[index] = Some(Bollinger {
            middle: mean,
            upper: mean + width,
            lower: mean - width,
        });
    }
    out
}

fn atr(highs: &[f64], lows: &[f64], closes: &[f64], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; closes.len()];
    if closes.len() <= period {
        return out;
    }
    // technicalindicators starts true range at the second candle (previous close
    // is required) and seeds Wilder's average on indices 1..=period.
    let mut ranges = vec![0.0; closes.len()];
    for index in 1..closes.len() {
        ranges[index] = (highs[index] - lows[index])
            .max((highs[index] - closes[index - 1]).abs())
            .max((lows[index] - closes[index - 1]).abs());
    }
    let mut previous = ranges[1..=period].iter().sum::<f64>() / period as f64;
    out[period] = Some(previous);
    for index in (period + 1)..closes.len() {
        previous = (previous * (period as f64 - 1.0) + ranges[index]) / period as f64;
        out[index] = Some(previous);
    }
    out
}

fn vwap(highs: &[f64], lows: &[f64], closes: &[f64], volumes: &[f64]) -> Vec<Option<f64>> {
    let mut cumulative_pv = 0.0;
    let mut cumulative_volume = 0.0;
    let mut out = vec![None; closes.len()];
    for index in 0..closes.len() {
        let typical = (highs[index] + lows[index] + closes[index]) / 3.0;
        cumulative_pv += typical * volumes[index];
        cumulative_volume += volumes[index];
        out[index] = Some(if cumulative_volume > 0.0 {
            cumulative_pv / cumulative_volume
        } else {
            closes[index]
        });
    }
    out
}

fn mfi(
    highs: &[f64],
    lows: &[f64],
    closes: &[f64],
    volumes: &[f64],
    period: usize,
) -> Vec<Option<f64>> {
    let mut out = vec![None; closes.len()];
    if closes.len() <= period {
        return out;
    }
    let typical: Vec<f64> = (0..closes.len())
        .map(|index| (highs[index] + lows[index] + closes[index]) / 3.0)
        .collect();
    let mut positive = 0.0;
    let mut negative = 0.0;
    for index in 1..=period {
        let flow = typical[index] * volumes[index];
        if typical[index] > typical[index - 1] {
            positive += flow;
        } else if typical[index] < typical[index - 1] {
            negative += flow;
        }
    }
    out[period] = Some(mfi_value(positive, negative));
    for index in (period + 1)..closes.len() {
        let incoming = typical[index] * volumes[index];
        let outgoing = typical[index - period] * volumes[index - period];
        if typical[index - period] > typical[index - period - 1] {
            positive -= outgoing;
        } else if typical[index - period] < typical[index - period - 1] {
            negative -= outgoing;
        }
        if typical[index] > typical[index - 1] {
            positive += incoming;
        } else if typical[index] < typical[index - 1] {
            negative += incoming;
        }
        out[index] = Some(mfi_value(positive, negative));
    }
    out
}

fn mfi_value(positive: f64, negative: f64) -> f64 {
    if negative == 0.0 {
        100.0
    } else {
        100.0 - 100.0 / (1.0 + positive / negative)
    }
}

fn psar(highs: &[f64], lows: &[f64], step: f64, max: f64) -> Vec<Option<f64>> {
    let mut out = vec![None; highs.len()];
    if highs.len() < 2 {
        return out;
    }
    let mut up = true;
    let mut acceleration = step;
    let mut extreme = highs[0];
    let mut sar = lows[0];
    out[0] = Some(sar);
    for index in 1..highs.len() {
        let previous = index - 1;
        sar += acceleration * (extreme - sar);
        if up {
            sar = sar.min(lows[previous]);
            if index >= 2 {
                sar = sar.min(lows[index - 2]);
            }
        } else {
            sar = sar.max(highs[previous]);
            if index >= 2 {
                sar = sar.max(highs[index - 2]);
            }
        }
        if up && lows[index] < sar {
            up = false;
            sar = extreme;
            extreme = lows[index];
            acceleration = step;
        } else if !up && highs[index] > sar {
            up = true;
            sar = extreme;
            extreme = highs[index];
            acceleration = step;
        } else if up && highs[index] > extreme {
            extreme = highs[index];
            acceleration = (acceleration + step).min(max);
        } else if !up && lows[index] < extreme {
            extreme = lows[index];
            acceleration = (acceleration + step).min(max);
        }
        out[index] = Some(sar);
    }
    out
}

fn wilder(values: &[f64], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; values.len()];
    if values.len() <= period {
        return out;
    }
    let mut previous = values[1..=period].iter().sum::<f64>() / period as f64;
    out[period] = Some(previous);
    for index in (period + 1)..values.len() {
        previous = (previous * (period as f64 - 1.0) + values[index]) / period as f64;
        out[index] = Some(previous);
    }
    out
}

fn adx(highs: &[f64], lows: &[f64], closes: &[f64], period: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; closes.len()];
    if closes.len() <= period * 2 {
        return out;
    }
    let mut true_range = vec![0.0; closes.len()];
    let mut plus_dm = vec![0.0; closes.len()];
    let mut minus_dm = vec![0.0; closes.len()];
    for index in 1..closes.len() {
        let up = highs[index] - highs[index - 1];
        let down = lows[index - 1] - lows[index];
        true_range[index] = (highs[index] - lows[index])
            .max((highs[index] - closes[index - 1]).abs())
            .max((lows[index] - closes[index - 1]).abs());
        plus_dm[index] = if up > down && up > 0.0 { up } else { 0.0 };
        minus_dm[index] = if down > up && down > 0.0 { down } else { 0.0 };
    }
    let smooth_tr = wilder(&true_range, period);
    let smooth_plus = wilder(&plus_dm, period);
    let smooth_minus = wilder(&minus_dm, period);
    let mut dx = vec![None; closes.len()];
    for index in period..closes.len() {
        if let (Some(tr), Some(plus), Some(minus)) =
            (smooth_tr[index], smooth_plus[index], smooth_minus[index])
        {
            if tr > 0.0 {
                let plus_di = plus * 100.0 / tr;
                let minus_di = minus * 100.0 / tr;
                let sum = plus_di + minus_di;
                if sum > 0.0 {
                    dx[index] = Some((plus_di - minus_di).abs() / sum * 100.0);
                }
            }
        }
    }
    let compact: Vec<f64> = dx[period..].iter().filter_map(|value| *value).collect();
    let smoothed = wilder(&compact, period);
    for (offset, value) in smoothed.iter().enumerate() {
        if let Some(value) = value {
            out[period + offset] = Some(*value);
        }
    }
    out
}

fn rolling_average(values: &[f64], window: usize) -> Vec<Option<f64>> {
    let mut out = vec![None; values.len()];
    if window == 0 {
        return out;
    }
    let mut sum = 0.0;
    for (index, value) in values.iter().enumerate() {
        sum += value;
        if index >= window {
            sum -= values[index - window];
        }
        out[index] = Some(sum / (index + 1).min(window) as f64);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn points(closes: Vec<f64>, volumes: Vec<f64>) -> Vec<HistoryPoint> {
        closes
            .into_iter()
            .zip(volumes)
            .enumerate()
            .map(|(index, (close, volume))| HistoryPoint {
                time: index as u64,
                open: Some(close * 0.995),
                high: Some(close * 1.005),
                low: Some(close * 0.995),
                close,
                volume: Some(volume),
            })
            .collect()
    }

    fn config(signals: &[&str], filters: &[&str], combine: &str) -> StrategyConfig {
        StrategyConfig {
            name: "test".to_owned(),
            signals: signals.iter().map(|value| value.to_string()).collect(),
            combine_mode: combine.to_owned(),
            filters: filters.iter().map(|value| value.to_string()).collect(),
            min_reserve_usd: None,
        }
    }

    fn evaluate(config: &StrategyConfig, points: &[HistoryPoint]) -> StrategyEvaluation {
        evaluate_latest(config, points, StrategyContext::default()).unwrap()
    }

    #[test]
    fn rejects_short_series() {
        let points = points(vec![1.0; 20], vec![10.0; 20]);
        assert!(evaluate_latest(
            &config(&["ema_cross"], &[], "AND"),
            &points,
            StrategyContext::default()
        )
        .is_none());
    }

    #[test]
    fn detects_uptrend_ema_cross() {
        let closes = (0..80).map(|index| 1.0 + index as f64 * 0.05).collect();
        let evaluation = evaluate(
            &config(&["ema_cross"], &[], "AND"),
            &points(closes, vec![100.0; 80]),
        );
        assert!(evaluation.signal);
        assert!(evaluation.entry);
    }

    #[test]
    fn or_combine_allows_oversold() {
        let closes: Vec<f64> = (0..80).map(|index| 2.0 - index as f64 * 0.02).collect();
        let evaluation = evaluate(
            &config(&["ema_cross", "rsi_reversion"], &[], "OR"),
            &points(closes, vec![100.0; 80]),
        );
        assert!(evaluation.signal, "oversold RSI should satisfy OR");
    }

    #[test]
    fn volume_spike_filter_blocks_quiet_volume() {
        let closes = (0..80).map(|index| 1.0 + index as f64 * 0.05).collect();
        let evaluation = evaluate(
            &config(&["ema_cross"], &["volume_spike"], "AND"),
            &points(closes, vec![100.0; 80]),
        );
        assert!(evaluation.signal);
        assert!(!evaluation.filters_pass);
        assert!(!evaluation.entry);
    }

    #[test]
    fn min_liquidity_skips_when_reserve_unknown() {
        let closes = (0..80).map(|index| 1.0 + index as f64 * 0.05).collect();
        let points = points(closes, vec![100.0; 80]);
        let mut config = config(&["ema_cross"], &["min_liquidity"], "AND");
        config.min_reserve_usd = Some(50_000.0);
        assert!(
            evaluate_latest(&config, &points, StrategyContext::default())
                .unwrap()
                .filters_pass
        );
        assert!(
            !evaluate_latest(
                &config,
                &points,
                StrategyContext {
                    reserve_usd: Some(10_000.0),
                    ..StrategyContext::default()
                }
            )
            .unwrap()
            .filters_pass
        );
    }

    #[test]
    fn pool_age_and_buy_pressure_filters_gate_entries() {
        let closes = (0..80).map(|index| 1.0 + index as f64 * 0.05).collect();
        let points = points(closes, vec![5_000.0; 80]);
        let age_config = config(&["ema_cross"], &["pool_age"], "AND");
        assert!(
            !evaluate_latest(
                &age_config,
                &points,
                StrategyContext {
                    pool_age_hours: Some(12.0),
                    ..StrategyContext::default()
                }
            )
            .unwrap()
            .filters_pass
        );
        assert!(
            evaluate_latest(
                &age_config,
                &points,
                StrategyContext {
                    pool_age_hours: Some(48.0),
                    ..StrategyContext::default()
                }
            )
            .unwrap()
            .filters_pass
        );

        let pressure_config = config(&["ema_cross"], &["buy_pressure"], "AND");
        assert!(
            !evaluate_latest(
                &pressure_config,
                &points,
                StrategyContext {
                    recent_buy_ratio: Some(0.4),
                    ..StrategyContext::default()
                }
            )
            .unwrap()
            .filters_pass
        );
        assert!(
            evaluate_latest(
                &pressure_config,
                &points,
                StrategyContext {
                    recent_buy_ratio: Some(0.6),
                    ..StrategyContext::default()
                }
            )
            .unwrap()
            .filters_pass
        );
    }

    #[test]
    fn validates_expanded_catalog() {
        let mut valid = config(&["triple_ema"], &["pool_age"], "AND");
        assert!(valid.validate().is_ok());
        valid.signals = vec!["nope".to_owned()];
        assert_eq!(valid.validate(), Err(StrategyError::InvalidSignals));

        let mut long_name = config(&["ema_cross"], &[], "AND");
        long_name.name = "x".repeat(65);
        assert_eq!(long_name.validate(), Err(StrategyError::InvalidName));
    }

    fn parity_points() -> Vec<HistoryPoint> {
        (0..120)
            .map(|index| {
                let close = 1.0 + (index as f64 / 5.0).sin() * 0.1 + index as f64 * 0.002;
                HistoryPoint {
                    time: index as u64 * 3_600,
                    close,
                    open: Some(close * 0.998),
                    high: Some(close * 1.01),
                    low: Some(close * 0.99),
                    volume: Some(1_000.0 + (index % 12) as f64 * 100.0),
                }
            })
            .collect()
    }

    fn assert_close(actual: Option<f64>, expected: f64) {
        let actual = actual.expect("indicator value");
        assert!(
            (actual - expected).abs() < 1e-9,
            "{actual} is not {expected}"
        );
    }

    #[test]
    fn matches_technicalindicators_on_the_last_candle() {
        // Expected values computed with technicalindicators 3.1.0 on this fixture.
        let points = parity_points();
        let evaluation = evaluate(&config(&["vwap_reclaim"], &[], "AND"), &points);
        assert!((evaluation.close - 1.1408201554256137).abs() < 1e-9);
        assert_close(evaluation.atr, 0.026044117643380615);
        assert_close(evaluation.rsi, 32.65);
        assert_close(evaluation.macd_hist, -0.015149647453419584);
        assert_close(evaluation.bb_lower, 1.0917200240997864);
        assert_close(evaluation.vwap, 1.1227041319688513);

        let signal = |id: &str| evaluate(&config(&[id], &[], "AND"), &points).signal;
        assert!(!signal("ema_cross"));
        assert!(!signal("macd_hist"));
        assert!(!signal("rsi_reversion"));
        assert!(!signal("bb_breakout"));
        assert!(signal("vwap_reclaim"));
    }

    #[test]
    fn detects_trend_signals_on_a_steady_uptrend() {
        let closes = (0..120).map(|index| 1.0 + index as f64 * 0.01).collect();
        let points = points(closes, vec![5_000.0; 120]);
        assert!(evaluate(&config(&["triple_ema"], &[], "AND"), &points).signal);
        assert!(evaluate(&config(&["psar_flip"], &[], "AND"), &points).signal);
        let trend = evaluate(&config(&["ema_cross"], &["adx_trend"], "AND"), &points);
        assert!(trend.filters_pass);
    }

    #[test]
    fn drops_only_the_open_candle() {
        let points = points(vec![1.0; 3], vec![1.0; 3]);
        let closed = closed_candles(&points, 1, 2);
        assert_eq!(closed.len(), 2);
        assert_eq!(closed.last().unwrap().time, 1);

        let closed = closed_candles(&points, 1, 3);
        assert_eq!(closed.len(), 3);
        assert!(closed_candles(&[], 1, 3).is_empty());
    }

    fn evaluation(
        close: f64,
        low: f64,
        signal: bool,
        entry: bool,
        exit_signal: bool,
        atr: Option<f64>,
    ) -> StrategyEvaluation {
        StrategyEvaluation {
            entry,
            signal,
            exit_signal,
            filters_pass: true,
            close,
            open: close,
            low,
            atr,
            rsi: None,
            macd_hist: None,
            bb_lower: None,
            bb_middle: None,
            bb_upper: None,
            vwap: None,
            adx: None,
        }
    }

    #[test]
    fn plans_position_transitions() {
        match next_action(
            false,
            None,
            None,
            &evaluation(1.0, 0.99, true, true, false, Some(0.1)),
            true,
        ) {
            StrategyAction::Enter { price, stop } => {
                assert!((price - 1.0).abs() < 1e-12);
                assert!((stop.unwrap() - 0.8).abs() < 1e-9);
            }
            other => panic!("expected entry, got {other:?}"),
        }

        assert_eq!(
            next_action(
                false,
                None,
                None,
                &evaluation(1.0, 0.99, false, false, false, None),
                true
            ),
            StrategyAction::Wait { signal: false }
        );
        assert_eq!(
            next_action(
                true,
                Some(1.0),
                Some(0.8),
                &evaluation(0.95, 0.9, true, true, false, None),
                false
            ),
            StrategyAction::Hold { signal: true }
        );

        match next_action(
            true,
            Some(1.0),
            Some(0.8),
            &evaluation(0.79, 0.79, true, false, false, None),
            false,
        ) {
            StrategyAction::Exit {
                price,
                reason,
                return_pct,
                signal,
            } => {
                assert!((price - 0.8).abs() < 1e-12);
                assert_eq!(reason, ExitReason::Stop);
                assert!((return_pct.unwrap() - -20.2).abs() < 1e-9);
                assert!(signal);
            }
            other => panic!("expected stop exit, got {other:?}"),
        }

        match next_action(
            true,
            Some(1.0),
            Some(0.8),
            &evaluation(0.95, 0.9, false, false, true, None),
            false,
        ) {
            StrategyAction::Exit {
                price,
                reason,
                return_pct,
                signal,
            } => {
                assert!((price - 0.95).abs() < 1e-12);
                assert_eq!(reason, ExitReason::Signal);
                assert!((return_pct.unwrap() - -5.2).abs() < 1e-9);
                assert!(!signal);
            }
            other => panic!("expected signal exit, got {other:?}"),
        }
    }
}
