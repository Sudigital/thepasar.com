//! Deterministic signal/filter engine shared by the live monitor and tests.
//!
//! Mirrors the browser backtest (`apps/web/src/lib/backtest.ts`): EMA 9/21,
//! MACD histogram, RSI 14, Bollinger lower band, cumulative VWAP, volume-spike,
//! buy-pressure, min-liquidity, and ATR stop.

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::history::HistoryPoint;

pub const SIGNAL_IDS: [&str; 5] = [
    "ema_cross",
    "macd_hist",
    "rsi_reversion",
    "bb_breakout",
    "vwap_reclaim",
];
pub const FILTER_IDS: [&str; 4] = ["min_liquidity", "volume_spike", "buy_pressure", "atr_stop"];
pub const WARMUP: usize = 35;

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
    /// Raw signal at the latest candle.
    pub signal: bool,
    /// Filters pass at the latest candle.
    pub filters_pass: bool,
    pub close: f64,
    pub open: f64,
    pub low: f64,
    pub atr: Option<f64>,
    pub rsi: Option<f64>,
    pub macd_hist: Option<f64>,
    pub bb_lower: Option<f64>,
    pub vwap: Option<f64>,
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
        let stop_hit = stop_price.is_some_and(|stop| evaluation.low <= stop);
        if stop_hit || !evaluation.signal {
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

/// Evaluate the latest candle. `reserve_usd = None` skips the min-liquidity
/// filter (same behavior as the browser backtest when pool reserve is absent).
pub fn evaluate_latest(
    config: &StrategyConfig,
    points: &[HistoryPoint],
    reserve_usd: Option<f64>,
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

    let ema_fast = ema(&closes, 9);
    let ema_slow = ema(&closes, 21);
    let macd_hist = macd_histogram(&closes);
    let rsi = rsi(&closes, 14);
    let bands = bollinger(&closes, 20, 2.0);
    let atr = atr(&highs, &lows, &closes, 14);
    let vwap = vwap(&highs, &lows, &closes, &volumes);
    let avg_volume = rolling_average(&volumes, 20);

    let index = points.len() - 1;
    let close = closes[index];
    let has = |id: &str| config.signals.iter().any(|signal| signal == id);
    let filter_has = |id: &str| config.filters.iter().any(|filter| filter == id);

    let mut checks = Vec::new();
    if has("ema_cross") {
        checks.push(match (ema_fast[index], ema_slow[index]) {
            (Some(fast), Some(slow)) => fast > slow,
            _ => false,
        });
    }
    if has("macd_hist") {
        checks.push(macd_hist[index].is_some_and(|value| value > 0.0));
    }
    if has("rsi_reversion") {
        checks.push(rsi[index].is_some_and(|value| value < 30.0));
    }
    if has("bb_breakout") {
        checks.push(match bands[index] {
            Some((_middle, lower)) => close < lower,
            None => false,
        });
    }
    if has("vwap_reclaim") {
        checks.push(vwap[index].is_some_and(|value| close > value));
    }
    if checks.is_empty() {
        return None;
    }
    let signal = if config.combine_mode == "AND" {
        checks.iter().all(|value| *value)
    } else {
        checks.iter().any(|value| *value)
    };

    let mut filters_pass = true;
    if filter_has("min_liquidity") {
        if let (Some(reserve), Some(minimum)) = (reserve_usd, config.min_reserve_usd) {
            if reserve < minimum {
                filters_pass = false;
            }
        }
    }
    if filters_pass && filter_has("volume_spike") {
        let average = avg_volume[index].unwrap_or(0.0);
        if !(average > 0.0 && volumes[index] > average * 1.5) {
            filters_pass = false;
        }
    }
    if filters_pass && filter_has("buy_pressure") {
        let average = avg_volume[index].unwrap_or(0.0);
        if !(close > opens[index] && volumes[index] >= average) {
            filters_pass = false;
        }
    }

    Some(StrategyEvaluation {
        entry: signal && filters_pass,
        signal,
        filters_pass,
        close,
        open: opens[index],
        low: lows[index],
        atr: atr[index],
        rsi: rsi[index],
        macd_hist: macd_hist[index],
        bb_lower: bands[index].map(|(_middle, lower)| lower),
        vwap: vwap[index],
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

fn bollinger(values: &[f64], period: usize, deviation: f64) -> Vec<Option<(f64, f64)>> {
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
        let lower = mean - deviation * variance.sqrt();
        out[index] = Some((mean, lower));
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

    #[test]
    fn rejects_short_series() {
        let points = points(vec![1.0; 20], vec![10.0; 20]);
        assert!(evaluate_latest(&config(&["ema_cross"], &[], "AND"), &points, None).is_none());
    }

    #[test]
    fn detects_uptrend_ema_cross() {
        let closes = (0..80).map(|index| 1.0 + index as f64 * 0.05).collect();
        let points = points(closes, vec![100.0; 80]);
        let evaluation =
            evaluate_latest(&config(&["ema_cross"], &[], "AND"), &points, None).unwrap();
        assert!(evaluation.signal);
        assert!(evaluation.entry);
    }

    #[test]
    fn or_combine_allows_oversold() {
        let closes: Vec<f64> = (0..60).map(|index| 2.0 - index as f64 * 0.02).collect();
        let points = points(closes, vec![100.0; 60]);
        let evaluation = evaluate_latest(
            &config(&["ema_cross", "rsi_reversion"], &[], "OR"),
            &points,
            None,
        )
        .unwrap();
        assert!(evaluation.signal, "oversold RSI should satisfy OR");
    }

    #[test]
    fn volume_spike_filter_blocks_quiet_volume() {
        let closes = (0..80).map(|index| 1.0 + index as f64 * 0.05).collect();
        let points = points(closes, vec![100.0; 80]);
        let evaluation = evaluate_latest(
            &config(&["ema_cross"], &["volume_spike"], "AND"),
            &points,
            None,
        )
        .unwrap();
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
        let evaluation = evaluate_latest(&config, &points, None).unwrap();
        assert!(evaluation.filters_pass);
        let evaluation = evaluate_latest(&config, &points, Some(10_000.0)).unwrap();
        assert!(!evaluation.filters_pass);
    }

    #[test]
    fn validates_configs() {
        let mut valid = config(&["ema_cross"], &["atr_stop"], "AND");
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
        let evaluation =
            evaluate_latest(&config(&["vwap_reclaim"], &[], "AND"), &points, None).unwrap();
        assert!((evaluation.close - 1.1408201554256137).abs() < 1e-9);
        assert_close(evaluation.atr, 0.026044117643380615);
        assert_close(evaluation.rsi, 32.65);
        assert_close(evaluation.macd_hist, -0.015149647453419584);
        assert_close(evaluation.bb_lower, 1.0917200240997864);
        assert_close(evaluation.vwap, 1.1227041319688513);

        let signal = |id: &str| {
            evaluate_latest(&config(&[id], &[], "AND"), &points, None)
                .unwrap()
                .signal
        };
        assert!(!signal("ema_cross"));
        assert!(!signal("macd_hist"));
        assert!(!signal("rsi_reversion"));
        assert!(!signal("bb_breakout"));
        assert!(signal("vwap_reclaim"));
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
        atr: Option<f64>,
    ) -> StrategyEvaluation {
        StrategyEvaluation {
            entry,
            signal,
            filters_pass: true,
            close,
            open: close,
            low,
            atr,
            rsi: None,
            macd_hist: None,
            bb_lower: None,
            vwap: None,
        }
    }

    #[test]
    fn plans_position_transitions() {
        match next_action(
            false,
            None,
            None,
            &evaluation(1.0, 0.99, true, true, Some(0.1)),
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
                &evaluation(1.0, 0.99, false, false, None),
                true
            ),
            StrategyAction::Wait { signal: false }
        );
        assert_eq!(
            next_action(
                true,
                Some(1.0),
                Some(0.8),
                &evaluation(0.95, 0.9, true, true, None),
                false
            ),
            StrategyAction::Hold { signal: true }
        );

        match next_action(
            true,
            Some(1.0),
            Some(0.8),
            &evaluation(0.9, 0.79, true, false, None),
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
            &evaluation(0.95, 0.9, false, false, None),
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
