use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::market::TokenFacts;

const MIN_LIQUIDITY_USD: f64 = 50_000.0;
const CAUTION_LIQUIDITY_USD: f64 = 250_000.0;
const MAX_TOP10_PCT: f64 = 60.0;
const CAUTION_TOP10_PCT: f64 = 40.0;
const MIN_POOL_AGE_DAYS: f64 = 1.0;
const MAX_SELL_PRESSURE: f64 = 0.6;
const AVOID_GT_SCORE: f64 = 30.0;
const CAUTION_GT_SCORE: f64 = 50.0;
const AVOID_DEV_HOLDING_PCT: f64 = 10.0;
const CAUTION_DEV_HOLDING_PCT: f64 = 5.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SafetyVerdict {
    LooksOk,
    Caution,
    Avoid,
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SafetyThresholds {
    pub liquidity_avoid_usd: f64,
    pub liquidity_caution_usd: f64,
    pub top10_caution_pct: f64,
    pub top10_avoid_pct: f64,
    pub gt_score_avoid: f64,
    pub gt_score_caution: f64,
    pub developer_holding_caution_pct: f64,
    pub developer_holding_avoid_pct: f64,
    pub pool_age_caution_days: f64,
    pub sell_pressure_caution_pct: f64,
}

impl SafetyThresholds {
    pub fn current() -> Self {
        Self {
            liquidity_avoid_usd: MIN_LIQUIDITY_USD,
            liquidity_caution_usd: CAUTION_LIQUIDITY_USD,
            top10_caution_pct: CAUTION_TOP10_PCT,
            top10_avoid_pct: MAX_TOP10_PCT,
            gt_score_avoid: AVOID_GT_SCORE,
            gt_score_caution: CAUTION_GT_SCORE,
            developer_holding_caution_pct: CAUTION_DEV_HOLDING_PCT,
            developer_holding_avoid_pct: AVOID_DEV_HOLDING_PCT,
            pool_age_caution_days: MIN_POOL_AGE_DAYS,
            sell_pressure_caution_pct: MAX_SELL_PRESSURE * 100.0,
        }
    }
}

impl Default for SafetyThresholds {
    fn default() -> Self {
        Self::current()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MarginBand {
    Ok,
    Caution,
    Avoid,
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MarginBoundary {
    pub threshold: f64,
    pub next_verdict: SafetyVerdict,
    pub distance: f64,
    pub summary: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SafetyMargin {
    pub metric: String,
    pub label: String,
    pub value: Option<f64>,
    pub unit: String,
    pub band: MarginBand,
    pub improving: Option<MarginBoundary>,
    pub worsening: Option<MarginBoundary>,
    pub summary: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub required_action: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SafetyCheck {
    pub verdict: SafetyVerdict,
    pub reasons: Vec<String>,
    pub passed: Vec<String>,
    pub evidence: TokenFacts,
    pub evidence_hash: String,
    pub computed_by: String,
    pub data_by: String,
    pub thresholds: SafetyThresholds,
    pub margins: Vec<SafetyMargin>,
}

pub fn check(facts: TokenFacts) -> SafetyCheck {
    let mut verdict = SafetyVerdict::LooksOk;
    let mut reasons = Vec::new();
    let mut passed = Vec::new();

    if facts
        .is_honeypot
        .as_deref()
        .map(str::trim)
        .is_some_and(|value| value.eq_ignore_ascii_case("yes"))
    {
        verdict = escalate(verdict, SafetyVerdict::Avoid);
        reasons.push("The honeypot flag is set.".to_owned());
    }
    if facts.security_checked && facts.mint_authority.is_none() {
        passed.push("Mint authority is renounced.".to_owned());
    } else if facts.mint_authority.is_some() {
        verdict = escalate(verdict, SafetyVerdict::Avoid);
        reasons.push("The mint authority is still live.".to_owned());
    }
    if facts.security_checked && facts.freeze_authority.is_none() {
        passed.push("Freeze authority is renounced.".to_owned());
    } else if facts.freeze_authority.is_some() {
        verdict = escalate(verdict, SafetyVerdict::Avoid);
        reasons.push("The freeze authority is still live.".to_owned());
    }
    if let Some(liquidity) = facts.liquidity_usd {
        if liquidity < MIN_LIQUIDITY_USD {
            verdict = escalate(verdict, SafetyVerdict::Avoid);
            reasons.push(format!("Liquidity is below ${MIN_LIQUIDITY_USD:.0}."));
        } else if liquidity >= CAUTION_LIQUIDITY_USD {
            passed.push(format!(
                "Liquidity is at least ${CAUTION_LIQUIDITY_USD:.0}."
            ));
        }
    }
    if let Some(top10) = facts.top10_holder_pct {
        if top10 > MAX_TOP10_PCT {
            verdict = escalate(verdict, SafetyVerdict::Avoid);
            reasons.push(format!(
                "Top 10 wallets excluding LP hold more than {MAX_TOP10_PCT:.0}%."
            ));
        } else if top10 > CAUTION_TOP10_PCT {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("Top 10 holder concentration excluding LP is high.".to_owned());
        } else {
            passed.push(format!("Top 10 excluding LP hold {top10:.1}%."));
        }
    }

    if !(facts.price_usd.is_some() || facts.liquidity_usd.is_some()) {
        verdict = escalate(verdict, SafetyVerdict::Unknown);
    } else {
        if !facts.security_checked {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("The security facts are unavailable.".to_owned());
        }
        if facts.top10_holder_pct.is_none() {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("Top 10 holder concentration excluding LP is unavailable.".to_owned());
        }
        if let Some(score) = facts.gt_score {
            if score < AVOID_GT_SCORE {
                verdict = escalate(verdict, SafetyVerdict::Avoid);
                reasons.push(format!("The GT score is very low ({score:.0})."));
            } else if score < CAUTION_GT_SCORE {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push(format!("The GT score is low ({score:.0})."));
            } else {
                passed.push(format!("GT score is {score:.0}."));
            }
        } else {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("The GT score is unavailable.".to_owned());
        }
        if let Some(holding) = facts.developer_holding_pct {
            if holding > AVOID_DEV_HOLDING_PCT {
                verdict = escalate(verdict, SafetyVerdict::Avoid);
                reasons.push(format!(
                    "The developer holds more than {AVOID_DEV_HOLDING_PCT:.0}%."
                ));
            } else if holding > CAUTION_DEV_HOLDING_PCT {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("The developer holding is high.".to_owned());
            } else {
                passed.push(format!("Developer holds {holding:.1}%."));
            }
        } else {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("Developer holding is unavailable.".to_owned());
        }
        if facts.price_usd.is_none() {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("A current price is unavailable.".to_owned());
        }
        if facts.liquidity_usd.is_none() {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("Liquidity is unavailable.".to_owned());
        }
        if let Some(liquidity) = facts.liquidity_usd {
            if liquidity < CAUTION_LIQUIDITY_USD {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("Liquidity is thin.".to_owned());
            }
        }
        match facts.pool_age_days {
            Some(age) if age < MIN_POOL_AGE_DAYS => {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("The oldest pool is less than a day old.".to_owned());
            }
            Some(_) => passed.push("Oldest pool is at least a day old.".to_owned()),
            None => {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("The oldest pool age is unavailable.".to_owned());
            }
        }
        match (facts.buys_24h, facts.sells_24h) {
            (Some(buys), Some(sells)) if buys.saturating_add(sells) > 0 => {
                let total = buys.saturating_add(sells);
                if (sells as f64 / total as f64) > MAX_SELL_PRESSURE {
                    verdict = escalate(verdict, SafetyVerdict::Caution);
                    reasons.push("Sells outnumber buys over 24h.".to_owned());
                }
            }
            _ => {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("24h buy and sell counts are unavailable or zero.".to_owned());
            }
        }
    }

    let evidence_hash = hex::encode(Sha256::digest(
        serde_json::to_vec(&facts).unwrap_or_default(),
    ));
    let thresholds = SafetyThresholds::current();
    let margins = build_margins(&facts, &thresholds);

    SafetyCheck {
        verdict,
        reasons,
        passed,
        evidence: facts,
        evidence_hash,
        computed_by: "ThePasar".to_owned(),
        data_by: "Coingecko API".to_owned(),
        thresholds,
        margins,
    }
}

fn build_margins(facts: &TokenFacts, thresholds: &SafetyThresholds) -> Vec<SafetyMargin> {
    vec![
        liquidity_margin(facts.liquidity_usd, thresholds),
        top10_margin(facts.top10_holder_pct, thresholds),
        gt_score_margin(facts.gt_score, thresholds),
        developer_holding_margin(facts.developer_holding_pct, thresholds),
        pool_age_margin(facts.pool_age_days, thresholds),
        sell_pressure_margin(facts.buys_24h, facts.sells_24h, thresholds),
        authority_margin(
            "mint_authority",
            "Mint authority",
            facts.mint_authority.as_deref(),
            facts.security_checked,
        ),
        authority_margin(
            "freeze_authority",
            "Freeze authority",
            facts.freeze_authority.as_deref(),
            facts.security_checked,
        ),
    ]
}

fn boundary(
    threshold: f64,
    next_verdict: SafetyVerdict,
    distance: f64,
    summary: String,
) -> Option<MarginBoundary> {
    Some(MarginBoundary {
        threshold,
        next_verdict,
        distance: distance.max(0.0),
        summary,
    })
}

fn format_usd(value: f64) -> String {
    if value >= 1_000_000.0 {
        format!("${:.2}M", value / 1_000_000.0)
    } else if value >= 1_000.0 {
        let thousands = value / 1_000.0;
        if (thousands.fract()).abs() < 1e-9 {
            format!("${thousands:.0}k")
        } else {
            format!("${thousands:.1}k")
        }
    } else {
        format!("${value:.0}")
    }
}

fn unknown_margin(metric: &str, label: &str, unit: &str, summary: &str) -> SafetyMargin {
    SafetyMargin {
        metric: metric.to_owned(),
        label: label.to_owned(),
        value: None,
        unit: unit.to_owned(),
        band: MarginBand::Unknown,
        improving: None,
        worsening: None,
        summary: summary.to_owned(),
        required_action: None,
    }
}

fn liquidity_margin(value: Option<f64>, thresholds: &SafetyThresholds) -> SafetyMargin {
    let Some(value) = value else {
        return unknown_margin("liquidity", "Liquidity", "usd", "Liquidity is unavailable.");
    };
    let avoid = thresholds.liquidity_avoid_usd;
    let caution = thresholds.liquidity_caution_usd;
    let (band, improving, worsening, summary) = if value < avoid {
        (
            MarginBand::Avoid,
            boundary(
                avoid,
                SafetyVerdict::Caution,
                avoid - value,
                format!(
                    "Liquidity needs to rise {} to {} to clear Avoid.",
                    format_usd(avoid - value),
                    format_usd(avoid)
                ),
            ),
            None,
            "Liquidity is below the Avoid threshold.".to_owned(),
        )
    } else if value < caution {
        (
            MarginBand::Caution,
            boundary(
                caution,
                SafetyVerdict::LooksOk,
                caution - value,
                format!(
                    "Liquidity needs to rise {} to {} to clear Caution.",
                    format_usd(caution - value),
                    format_usd(caution)
                ),
            ),
            boundary(
                avoid,
                SafetyVerdict::Avoid,
                value - avoid,
                format!(
                    "Liquidity has {} headroom before Avoid at {}.",
                    format_usd(value - avoid),
                    format_usd(avoid)
                ),
            ),
            "Liquidity is thin.".to_owned(),
        )
    } else {
        (
            MarginBand::Ok,
            None,
            boundary(
                caution,
                SafetyVerdict::Caution,
                value - caution,
                format!(
                    "Liquidity has {} headroom before Caution at {}.",
                    format_usd(value - caution),
                    format_usd(caution)
                ),
            ),
            "Liquidity is comfortable.".to_owned(),
        )
    };
    SafetyMargin {
        metric: "liquidity".to_owned(),
        label: "Liquidity".to_owned(),
        value: Some(value),
        unit: "usd".to_owned(),
        band,
        improving,
        worsening,
        summary,
        required_action: None,
    }
}

fn top10_margin(value: Option<f64>, thresholds: &SafetyThresholds) -> SafetyMargin {
    let Some(value) = value else {
        return unknown_margin(
            "top10",
            "Top 10",
            "pct",
            "Top 10 holder concentration is unavailable.",
        );
    };
    let caution = thresholds.top10_caution_pct;
    let avoid = thresholds.top10_avoid_pct;
    let (band, improving, worsening, summary) = if value > avoid {
        (
            MarginBand::Avoid,
            boundary(
                avoid,
                SafetyVerdict::Caution,
                value - avoid,
                format!(
                    "Top 10 needs to fall {:.1} pts to {:.1}% or below to clear Avoid.",
                    value - avoid,
                    avoid
                ),
            ),
            None,
            "Top 10 holder concentration is above Avoid.".to_owned(),
        )
    } else if value > caution {
        (
            MarginBand::Caution,
            boundary(
                caution,
                SafetyVerdict::LooksOk,
                value - caution,
                format!(
                    "Top 10 needs to fall {:.1} pts to {:.1}% or below to clear Caution.",
                    value - caution,
                    caution
                ),
            ),
            boundary(
                avoid,
                SafetyVerdict::Avoid,
                avoid - value,
                format!(
                    "Top 10 has {:.1} pts headroom before Avoid at {:.1}%.",
                    avoid - value,
                    avoid
                ),
            ),
            "Top 10 holder concentration excluding LP is high.".to_owned(),
        )
    } else {
        (
            MarginBand::Ok,
            None,
            boundary(
                caution,
                SafetyVerdict::Caution,
                caution - value,
                format!(
                    "Top 10 has {:.1} pts headroom before Caution at {:.1}%.",
                    caution - value,
                    caution
                ),
            ),
            "Top 10 concentration is within bounds.".to_owned(),
        )
    };
    SafetyMargin {
        metric: "top10".to_owned(),
        label: "Top 10".to_owned(),
        value: Some(value),
        unit: "pct".to_owned(),
        band,
        improving,
        worsening,
        summary,
        required_action: None,
    }
}

fn gt_score_margin(value: Option<f64>, thresholds: &SafetyThresholds) -> SafetyMargin {
    let Some(value) = value else {
        return unknown_margin(
            "gt_score",
            "GT score",
            "score",
            "The GT score is unavailable.",
        );
    };
    let avoid = thresholds.gt_score_avoid;
    let caution = thresholds.gt_score_caution;
    let (band, improving, worsening, summary) = if value < avoid {
        (
            MarginBand::Avoid,
            boundary(
                avoid,
                SafetyVerdict::Caution,
                avoid - value,
                format!(
                    "GT score needs to rise {:.1} pts to {:.0} to clear Avoid.",
                    avoid - value,
                    avoid
                ),
            ),
            None,
            "The GT score is very low.".to_owned(),
        )
    } else if value < caution {
        (
            MarginBand::Caution,
            boundary(
                caution,
                SafetyVerdict::LooksOk,
                caution - value,
                format!(
                    "GT score needs to rise {:.1} pts to {:.0} to clear Caution.",
                    caution - value,
                    caution
                ),
            ),
            boundary(
                avoid,
                SafetyVerdict::Avoid,
                value - avoid,
                format!(
                    "GT score has {:.1} pts headroom before Avoid at {:.0}.",
                    value - avoid,
                    avoid
                ),
            ),
            "The GT score is low.".to_owned(),
        )
    } else {
        (
            MarginBand::Ok,
            None,
            boundary(
                caution,
                SafetyVerdict::Caution,
                value - caution,
                format!(
                    "GT score has {:.1} pts headroom before Caution at {:.0}.",
                    value - caution,
                    caution
                ),
            ),
            "The GT score is healthy.".to_owned(),
        )
    };
    SafetyMargin {
        metric: "gt_score".to_owned(),
        label: "GT score".to_owned(),
        value: Some(value),
        unit: "score".to_owned(),
        band,
        improving,
        worsening,
        summary,
        required_action: None,
    }
}

fn developer_holding_margin(value: Option<f64>, thresholds: &SafetyThresholds) -> SafetyMargin {
    let Some(value) = value else {
        return unknown_margin(
            "developer_holding",
            "Developer holding",
            "pct",
            "Developer holding is unavailable.",
        );
    };
    let caution = thresholds.developer_holding_caution_pct;
    let avoid = thresholds.developer_holding_avoid_pct;
    let (band, improving, worsening, summary) = if value > avoid {
        (
            MarginBand::Avoid,
            boundary(
                avoid,
                SafetyVerdict::Caution,
                value - avoid,
                format!(
                    "Developer holding needs to fall {:.1} pts to {:.1}% or below to clear Avoid.",
                    value - avoid,
                    avoid
                ),
            ),
            None,
            "The developer holds above the Avoid threshold.".to_owned(),
        )
    } else if value > caution {
        (
            MarginBand::Caution,
            boundary(
                caution,
                SafetyVerdict::LooksOk,
                value - caution,
                format!(
                    "Developer holding needs to fall {:.1} pts to {:.1}% or below to clear Caution.",
                    value - caution,
                    caution
                ),
            ),
            boundary(
                avoid,
                SafetyVerdict::Avoid,
                avoid - value,
                format!(
                    "Developer holding has {:.1} pts headroom before Avoid at {:.1}%.",
                    avoid - value,
                    avoid
                ),
            ),
            "The developer holding is high.".to_owned(),
        )
    } else {
        (
            MarginBand::Ok,
            None,
            boundary(
                caution,
                SafetyVerdict::Caution,
                caution - value,
                format!(
                    "Developer holding has {:.1} pts headroom before Caution at {:.1}%.",
                    caution - value,
                    caution
                ),
            ),
            "Developer holding is within bounds.".to_owned(),
        )
    };
    SafetyMargin {
        metric: "developer_holding".to_owned(),
        label: "Developer holding".to_owned(),
        value: Some(value),
        unit: "pct".to_owned(),
        band,
        improving,
        worsening,
        summary,
        required_action: None,
    }
}

fn pool_age_margin(value: Option<f64>, thresholds: &SafetyThresholds) -> SafetyMargin {
    let Some(value) = value else {
        return unknown_margin(
            "pool_age",
            "Pool age",
            "days",
            "The oldest pool age is unavailable.",
        );
    };
    let caution = thresholds.pool_age_caution_days;
    let (band, improving, worsening, summary) = if value < caution {
        (
            MarginBand::Caution,
            boundary(
                caution,
                SafetyVerdict::LooksOk,
                caution - value,
                format!(
                    "Pool age needs to rise {:.1} days to {:.1} days to clear Caution.",
                    caution - value,
                    caution
                ),
            ),
            None,
            "The oldest pool is less than a day old.".to_owned(),
        )
    } else {
        (
            MarginBand::Ok,
            None,
            boundary(
                caution,
                SafetyVerdict::Caution,
                value - caution,
                format!(
                    "Pool age has {:.1} days headroom before Caution at {:.1} days.",
                    value - caution,
                    caution
                ),
            ),
            "Oldest pool is at least a day old.".to_owned(),
        )
    };
    SafetyMargin {
        metric: "pool_age".to_owned(),
        label: "Pool age".to_owned(),
        value: Some(value),
        unit: "days".to_owned(),
        band,
        improving,
        worsening,
        summary,
        required_action: None,
    }
}

fn sell_pressure_margin(
    buys: Option<u64>,
    sells: Option<u64>,
    thresholds: &SafetyThresholds,
) -> SafetyMargin {
    let (Some(buys), Some(sells)) = (buys, sells) else {
        return unknown_margin(
            "sell_pressure",
            "Sell pressure",
            "pct",
            "24h buy and sell counts are unavailable or zero.",
        );
    };
    let total = buys.saturating_add(sells);
    if total == 0 {
        return unknown_margin(
            "sell_pressure",
            "Sell pressure",
            "pct",
            "24h buy and sell counts are unavailable or zero.",
        );
    }
    let ratio = sells as f64 / total as f64;
    let value = ratio * 100.0;
    let caution = thresholds.sell_pressure_caution_pct;
    let (band, improving, worsening, summary) = if ratio > MAX_SELL_PRESSURE {
        (
            MarginBand::Caution,
            boundary(
                caution,
                SafetyVerdict::LooksOk,
                value - caution,
                format!(
                    "Sell pressure needs to fall {:.1} pts to {:.1}% or below to clear Caution.",
                    value - caution,
                    caution
                ),
            ),
            None,
            "Sells outnumber buys over 24h.".to_owned(),
        )
    } else {
        (
            MarginBand::Ok,
            None,
            boundary(
                caution,
                SafetyVerdict::Caution,
                caution - value,
                format!(
                    "Sell pressure has {:.1} pts headroom before Caution at {:.1}%.",
                    caution - value,
                    caution
                ),
            ),
            "Sell pressure is within bounds.".to_owned(),
        )
    };
    SafetyMargin {
        metric: "sell_pressure".to_owned(),
        label: "Sell pressure".to_owned(),
        value: Some(value),
        unit: "pct".to_owned(),
        band,
        improving,
        worsening,
        summary,
        required_action: None,
    }
}

fn authority_margin(
    metric: &str,
    label: &str,
    authority: Option<&str>,
    security_checked: bool,
) -> SafetyMargin {
    if authority.is_some() {
        SafetyMargin {
            metric: metric.to_owned(),
            label: label.to_owned(),
            value: None,
            unit: "status".to_owned(),
            band: MarginBand::Avoid,
            improving: None,
            worsening: None,
            summary: format!("{label} is live."),
            required_action: Some(format!(
                "Revoke the {} before treating this token as safe.",
                label.to_lowercase()
            )),
        }
    } else if security_checked {
        SafetyMargin {
            metric: metric.to_owned(),
            label: label.to_owned(),
            value: None,
            unit: "status".to_owned(),
            band: MarginBand::Ok,
            improving: None,
            worsening: None,
            summary: format!("{label} is renounced."),
            required_action: None,
        }
    } else {
        unknown_margin(metric, label, "status", "Security facts are unavailable.")
    }
}

fn escalate(current: SafetyVerdict, next: SafetyVerdict) -> SafetyVerdict {
    fn rank(verdict: SafetyVerdict) -> u8 {
        match verdict {
            SafetyVerdict::LooksOk => 0,
            SafetyVerdict::Unknown => 1,
            SafetyVerdict::Caution => 2,
            SafetyVerdict::Avoid => 3,
        }
    }
    if rank(next) > rank(current) {
        next
    } else {
        current
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base_facts() -> TokenFacts {
        TokenFacts {
            address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263".to_owned(),
            name: Some("Bonk".to_owned()),
            symbol: Some("Bonk".to_owned()),
            image_url: None,
            price_usd: Some(0.0000019),
            change_24h: Some(1.2),
            liquidity_usd: Some(500_000.0),
            pool_age_days: Some(30.0),
            volume_24h: Some(50_000.0),
            gt_score: Some(59.0),
            is_honeypot: Some("no".to_owned()),
            developer_holding_pct: Some(0.0),
            mint_authority: None,
            freeze_authority: None,
            security_checked: true,
            holders: Some(1_000_000),
            top10_holder_pct: Some(30.0),
            buys_24h: Some(100),
            sells_24h: Some(90),
            observed_at: 1_760_000_000,
        }
    }

    #[test]
    fn looks_ok_when_all_checks_pass() {
        let check = check(base_facts());
        assert_eq!(check.verdict, SafetyVerdict::LooksOk);
        assert!(check.reasons.is_empty());
        assert!(check
            .passed
            .iter()
            .any(|item| item.contains("Mint authority is renounced")));
        assert!(check
            .passed
            .iter()
            .any(|item| item.contains("Freeze authority is renounced")));
        assert!(check
            .passed
            .iter()
            .any(|item| item.contains("Top 10 excluding LP hold 30.0%")));
        assert!(check
            .passed
            .iter()
            .any(|item| item.contains("Developer holds 0.0%")));
    }

    #[test]
    fn avoids_live_authority_and_low_liquidity() {
        let mut facts = base_facts();
        facts.mint_authority = Some("Mint".to_owned());
        assert_eq!(check(facts).verdict, SafetyVerdict::Avoid);

        let mut low = base_facts();
        low.liquidity_usd = Some(49_999.0);
        assert_eq!(check(low).verdict, SafetyVerdict::Avoid);
    }

    #[test]
    fn ignores_unknown_honeypot_on_solana() {
        let mut facts = base_facts();
        facts.is_honeypot = Some("unknown".to_owned());
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::LooksOk);
        assert!(!result
            .reasons
            .iter()
            .any(|reason| reason.to_lowercase().contains("honeypot")));
    }

    #[test]
    fn avoids_an_explicit_honeypot_flag() {
        let mut facts = base_facts();
        facts.is_honeypot = Some(" YES ".to_owned());
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Avoid);
        assert!(result
            .reasons
            .iter()
            .any(|reason| reason.to_lowercase().contains("honeypot")));
    }

    #[test]
    fn cautions_and_avoids_low_gt_score() {
        let mut low = base_facts();
        low.gt_score = Some(45.0);
        assert_eq!(check(low).verdict, SafetyVerdict::Caution);

        let mut very_low = base_facts();
        very_low.gt_score = Some(20.0);
        assert_eq!(check(very_low).verdict, SafetyVerdict::Avoid);
    }

    #[test]
    fn cautions_when_gt_score_is_unavailable() {
        let mut facts = base_facts();
        facts.gt_score = None;
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Caution);
        assert!(result
            .reasons
            .iter()
            .any(|reason| reason.contains("GT score") && reason.contains("unavailable")));
    }

    #[test]
    fn cautions_on_concentration() {
        let mut concentrated = base_facts();
        concentrated.top10_holder_pct = Some(45.0);
        assert_eq!(check(concentrated).verdict, SafetyVerdict::Caution);
    }

    #[test]
    fn cautions_when_top10_concentration_is_unavailable() {
        let mut facts = base_facts();
        facts.top10_holder_pct = None;
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Caution);
        assert!(result
            .reasons
            .iter()
            .any(|reason| reason.contains("Top 10") && reason.contains("unavailable")));
    }

    #[test]
    fn cautions_when_developer_holding_is_unavailable() {
        let mut facts = base_facts();
        facts.developer_holding_pct = None;
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Caution);
        assert!(result
            .reasons
            .iter()
            .any(|reason| reason.contains("Developer holding") && reason.contains("unavailable")));
    }

    #[test]
    fn cautions_when_pool_age_is_unavailable() {
        let mut facts = base_facts();
        facts.pool_age_days = None;
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Caution);
        assert!(result
            .reasons
            .iter()
            .any(|reason| reason.contains("pool age") && reason.contains("unavailable")));
        assert_eq!(margin(&result, "pool_age").band, MarginBand::Unknown);
    }

    #[test]
    fn cautions_when_sell_pressure_is_unavailable() {
        for facts in [
            {
                let mut facts = base_facts();
                facts.buys_24h = None;
                facts
            },
            {
                let mut facts = base_facts();
                facts.sells_24h = None;
                facts
            },
            {
                let mut facts = base_facts();
                facts.buys_24h = Some(0);
                facts.sells_24h = Some(0);
                facts
            },
        ] {
            let result = check(facts);
            assert_eq!(result.verdict, SafetyVerdict::Caution);
            assert!(result
                .reasons
                .iter()
                .any(|reason| reason.contains("buy and sell") && reason.contains("unavailable")));
            assert_eq!(margin(&result, "sell_pressure").band, MarginBand::Unknown);
        }
    }

    #[test]
    fn cautions_and_avoids_developer_holding() {
        let mut high = base_facts();
        high.developer_holding_pct = Some(6.0);
        assert_eq!(check(high).verdict, SafetyVerdict::Caution);

        let mut very_high = base_facts();
        very_high.developer_holding_pct = Some(12.0);
        assert_eq!(check(very_high).verdict, SafetyVerdict::Avoid);
    }

    #[test]
    fn evidence_hash_is_deterministic_and_attributed() {
        let first = check(base_facts());
        let second = check(base_facts());
        assert_eq!(first.computed_by, "ThePasar");
        assert_eq!(first.data_by, "Coingecko API");
        assert_eq!(first.evidence_hash.len(), 64);
        assert_eq!(first.evidence_hash, second.evidence_hash);
    }

    fn margin<'a>(check: &'a SafetyCheck, metric: &str) -> &'a SafetyMargin {
        check
            .margins
            .iter()
            .find(|margin| margin.metric == metric)
            .unwrap_or_else(|| panic!("missing margin for {metric}"))
    }

    #[test]
    fn looks_ok_margins_show_headroom_and_thresholds() {
        let result = check(base_facts());
        assert_eq!(result.verdict, SafetyVerdict::LooksOk);
        assert_eq!(result.thresholds.liquidity_avoid_usd, 50_000.0);
        assert_eq!(result.thresholds.liquidity_caution_usd, 250_000.0);
        assert_eq!(result.thresholds.top10_caution_pct, 40.0);
        assert_eq!(result.thresholds.top10_avoid_pct, 60.0);
        assert_eq!(result.thresholds.gt_score_avoid, 30.0);
        assert_eq!(result.thresholds.gt_score_caution, 50.0);
        assert_eq!(result.thresholds.developer_holding_caution_pct, 5.0);
        assert_eq!(result.thresholds.developer_holding_avoid_pct, 10.0);
        assert_eq!(result.thresholds.pool_age_caution_days, 1.0);
        assert_eq!(result.thresholds.sell_pressure_caution_pct, 60.0);

        let liquidity = margin(&result, "liquidity");
        assert_eq!(liquidity.band, MarginBand::Ok);
        assert!(liquidity.improving.is_none());
        let worsening = liquidity.worsening.as_ref().expect("liquidity headroom");
        assert_eq!(worsening.threshold, 250_000.0);
        assert_eq!(worsening.next_verdict, SafetyVerdict::Caution);
        assert!((worsening.distance - 250_000.0).abs() < 1e-6);
        assert!(worsening.summary.contains("headroom"));

        let top10 = margin(&result, "top10");
        assert_eq!(top10.band, MarginBand::Ok);
        let top10_worse = top10.worsening.as_ref().expect("top10 headroom");
        assert_eq!(top10_worse.threshold, 40.0);
        assert_eq!(top10_worse.next_verdict, SafetyVerdict::Caution);
        assert!((top10_worse.distance - 10.0).abs() < 1e-6);

        let gt = margin(&result, "gt_score");
        assert_eq!(gt.band, MarginBand::Ok);
        assert!((gt.worsening.as_ref().expect("gt headroom").distance - 9.0).abs() < 1e-6);

        let dev = margin(&result, "developer_holding");
        assert_eq!(dev.band, MarginBand::Ok);
        assert!((dev.worsening.as_ref().expect("dev headroom").distance - 5.0).abs() < 1e-6);

        let age = margin(&result, "pool_age");
        assert_eq!(age.band, MarginBand::Ok);
        assert!((age.worsening.as_ref().expect("age headroom").distance - 29.0).abs() < 1e-6);

        let sell = margin(&result, "sell_pressure");
        assert_eq!(sell.band, MarginBand::Ok);
        assert!(sell.value.is_some());
        let sell_worse = sell.worsening.as_ref().expect("sell headroom");
        assert_eq!(sell_worse.threshold, 60.0);
        assert!((sell_worse.distance - (60.0 - sell.value.unwrap())).abs() < 1e-6);

        assert_eq!(margin(&result, "mint_authority").band, MarginBand::Ok);
        assert_eq!(margin(&result, "freeze_authority").band, MarginBand::Ok);
    }

    #[test]
    fn caution_margin_reports_distance_to_clear_top10() {
        let mut facts = base_facts();
        facts.top10_holder_pct = Some(40.36);
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Caution);

        let top10 = margin(&result, "top10");
        assert_eq!(top10.band, MarginBand::Caution);
        let improving = top10.improving.as_ref().expect("top10 recovery");
        assert_eq!(improving.threshold, 40.0);
        assert_eq!(improving.next_verdict, SafetyVerdict::LooksOk);
        assert!((improving.distance - 0.36).abs() < 1e-6);
        assert!(improving.summary.contains("40.0%"));
        let worsening = top10.worsening.as_ref().expect("top10 worsening");
        assert_eq!(worsening.threshold, 60.0);
        assert_eq!(worsening.next_verdict, SafetyVerdict::Avoid);
        assert!((worsening.distance - 19.64).abs() < 1e-6);
    }

    #[test]
    fn avoid_margins_report_recovery_distance() {
        let mut facts = base_facts();
        facts.liquidity_usd = Some(30_000.0);
        facts.developer_holding_pct = Some(12.0);
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Avoid);

        let liquidity = margin(&result, "liquidity");
        assert_eq!(liquidity.band, MarginBand::Avoid);
        assert!(liquidity.worsening.is_none());
        let recovery = liquidity.improving.as_ref().expect("liquidity recovery");
        assert_eq!(recovery.threshold, 50_000.0);
        assert_eq!(recovery.next_verdict, SafetyVerdict::Caution);
        assert!((recovery.distance - 20_000.0).abs() < 1e-6);

        let dev = margin(&result, "developer_holding");
        assert_eq!(dev.band, MarginBand::Avoid);
        assert!((dev.improving.as_ref().expect("dev recovery").distance - 2.0).abs() < 1e-6);
    }

    #[test]
    fn margin_boundaries_match_check_operators_exactly() {
        let mut facts = base_facts();
        facts.liquidity_usd = Some(50_000.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Caution);
        assert_eq!(margin(&check(facts), "liquidity").band, MarginBand::Caution);

        let mut facts = base_facts();
        facts.liquidity_usd = Some(250_000.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::LooksOk);
        assert_eq!(margin(&check(facts), "liquidity").band, MarginBand::Ok);

        let mut facts = base_facts();
        facts.liquidity_usd = Some(49_999.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Avoid);
        assert_eq!(margin(&check(facts), "liquidity").band, MarginBand::Avoid);

        let mut facts = base_facts();
        facts.top10_holder_pct = Some(40.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::LooksOk);
        assert_eq!(margin(&check(facts), "top10").band, MarginBand::Ok);

        let mut facts = base_facts();
        facts.top10_holder_pct = Some(60.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Caution);
        assert_eq!(margin(&check(facts), "top10").band, MarginBand::Caution);

        let mut facts = base_facts();
        facts.top10_holder_pct = Some(60.001);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Avoid);
        assert_eq!(margin(&check(facts), "top10").band, MarginBand::Avoid);

        let mut facts = base_facts();
        facts.gt_score = Some(30.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Caution);
        assert_eq!(margin(&check(facts), "gt_score").band, MarginBand::Caution);

        let mut facts = base_facts();
        facts.gt_score = Some(50.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::LooksOk);
        assert_eq!(margin(&check(facts), "gt_score").band, MarginBand::Ok);

        let mut facts = base_facts();
        facts.developer_holding_pct = Some(5.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::LooksOk);
        assert_eq!(
            margin(&check(facts), "developer_holding").band,
            MarginBand::Ok
        );

        let mut facts = base_facts();
        facts.developer_holding_pct = Some(10.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Caution);
        assert_eq!(
            margin(&check(facts), "developer_holding").band,
            MarginBand::Caution
        );

        let mut facts = base_facts();
        facts.developer_holding_pct = Some(10.001);
        assert_eq!(check(facts).verdict, SafetyVerdict::Avoid);

        let mut facts = base_facts();
        facts.pool_age_days = Some(1.0);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::LooksOk);
        assert_eq!(margin(&check(facts), "pool_age").band, MarginBand::Ok);

        let mut facts = base_facts();
        facts.pool_age_days = Some(0.999);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::Caution);
        assert_eq!(margin(&check(facts), "pool_age").band, MarginBand::Caution);

        let mut facts = base_facts();
        facts.buys_24h = Some(40);
        facts.sells_24h = Some(60);
        assert_eq!(check(facts.clone()).verdict, SafetyVerdict::LooksOk);
        assert_eq!(margin(&check(facts), "sell_pressure").band, MarginBand::Ok);

        let mut facts = base_facts();
        facts.buys_24h = Some(39);
        facts.sells_24h = Some(61);
        assert_eq!(check(facts).verdict, SafetyVerdict::Caution);
    }

    #[test]
    fn unavailable_facts_mark_margins_unknown() {
        let mut facts = base_facts();
        facts.liquidity_usd = None;
        facts.top10_holder_pct = None;
        facts.gt_score = None;
        facts.developer_holding_pct = None;
        facts.pool_age_days = None;
        facts.buys_24h = None;
        facts.sells_24h = None;
        facts.security_checked = false;
        let result = check(facts);

        for metric in [
            "liquidity",
            "top10",
            "gt_score",
            "developer_holding",
            "pool_age",
            "sell_pressure",
            "mint_authority",
            "freeze_authority",
        ] {
            let row = margin(&result, metric);
            assert_eq!(row.band, MarginBand::Unknown, "{metric} band");
            assert!(row.value.is_none(), "{metric} value");
            assert!(row.improving.is_none(), "{metric} improving");
            assert!(row.worsening.is_none(), "{metric} worsening");
        }
    }

    #[test]
    fn live_authorities_show_required_action() {
        let mut facts = base_facts();
        facts.mint_authority = Some("Mint".to_owned());
        facts.freeze_authority = Some("Freeze".to_owned());
        let result = check(facts);
        assert_eq!(result.verdict, SafetyVerdict::Avoid);

        let mint = margin(&result, "mint_authority");
        assert_eq!(mint.band, MarginBand::Avoid);
        assert!(mint
            .required_action
            .as_deref()
            .is_some_and(|action| action.contains("mint authority")));
        assert!(mint.improving.is_none());
        assert!(mint.worsening.is_none());

        let freeze = margin(&result, "freeze_authority");
        assert_eq!(freeze.band, MarginBand::Avoid);
        assert!(freeze
            .required_action
            .as_deref()
            .is_some_and(|action| action.contains("freeze authority")));
    }

    #[test]
    fn check_serializes_thresholds_and_margins() {
        let result = check(base_facts());
        let json = serde_json::to_value(&result).expect("serialize safety check");
        assert!(json["thresholds"]["top10_caution_pct"].is_number());
        let margins = json["margins"].as_array().expect("margins array");
        assert_eq!(margins.len(), 8);
        let top10 = margins
            .iter()
            .find(|row| row["metric"] == "top10")
            .expect("top10 row");
        assert_eq!(top10["band"], "ok");
        assert_eq!(top10["worsening"]["next_verdict"], "caution");
        assert!(top10["worsening"]["distance"].is_number());
        assert!(top10["worsening"]["summary"].is_string());
    }
}
