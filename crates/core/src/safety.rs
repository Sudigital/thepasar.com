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
pub struct SafetyCheck {
    pub verdict: SafetyVerdict,
    pub reasons: Vec<String>,
    pub passed: Vec<String>,
    pub evidence: TokenFacts,
    pub evidence_hash: String,
    pub computed_by: String,
    pub data_by: String,
}

pub fn check(facts: TokenFacts) -> SafetyCheck {
    let mut verdict = SafetyVerdict::LooksOk;
    let mut reasons = Vec::new();
    let mut passed = Vec::new();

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
        if let Some(age) = facts.pool_age_days {
            if age < MIN_POOL_AGE_DAYS {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("The oldest pool is less than a day old.".to_owned());
            } else {
                passed.push("Oldest pool is at least a day old.".to_owned());
            }
        }
        if let (Some(buys), Some(sells)) = (facts.buys_24h, facts.sells_24h) {
            let total = buys.saturating_add(sells);
            if total > 0 && (sells as f64 / total as f64) > MAX_SELL_PRESSURE {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("Sells outnumber buys over 24h.".to_owned());
            }
        }
    }

    let evidence_hash = hex::encode(Sha256::digest(
        serde_json::to_vec(&facts).unwrap_or_default(),
    ));

    SafetyCheck {
        verdict,
        reasons,
        passed,
        evidence: facts,
        evidence_hash,
        computed_by: "ThePasar".to_owned(),
        data_by: "Coingecko API".to_owned(),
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
}
