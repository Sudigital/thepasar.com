use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::market::TokenFacts;

const MIN_LIQUIDITY_USD: f64 = 50_000.0;
const CAUTION_LIQUIDITY_USD: f64 = 250_000.0;
const MAX_TOP10_PCT: f64 = 60.0;
const CAUTION_TOP10_PCT: f64 = 40.0;
const MIN_POOL_AGE_DAYS: f64 = 1.0;
const MAX_SELL_PRESSURE: f64 = 0.6;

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
    pub evidence: TokenFacts,
    pub evidence_hash: String,
    pub computed_by: String,
    pub data_by: String,
}

pub fn check(facts: TokenFacts) -> SafetyCheck {
    let mut verdict = SafetyVerdict::LooksOk;
    let mut reasons = Vec::new();
    let honeypot = facts.is_honeypot.as_deref().map(str::trim);

    if honeypot.is_some_and(|value| value.eq_ignore_ascii_case("yes")) {
        verdict = escalate(verdict, SafetyVerdict::Avoid);
        reasons.push("The honeypot flag is set.".to_owned());
    }
    if facts.mint_authority.is_some() {
        verdict = escalate(verdict, SafetyVerdict::Avoid);
        reasons.push("The mint authority is still live.".to_owned());
    }
    if facts.freeze_authority.is_some() {
        verdict = escalate(verdict, SafetyVerdict::Avoid);
        reasons.push("The freeze authority is still live.".to_owned());
    }
    if let Some(liquidity) = facts.liquidity_usd {
        if liquidity < MIN_LIQUIDITY_USD {
            verdict = escalate(verdict, SafetyVerdict::Avoid);
            reasons.push(format!("Liquidity is below ${MIN_LIQUIDITY_USD:.0}."));
        }
    }
    if let Some(top10) = facts.top10_holder_pct {
        if top10 > MAX_TOP10_PCT {
            verdict = escalate(verdict, SafetyVerdict::Avoid);
            reasons.push(format!(
                "The top 10 wallets hold more than {MAX_TOP10_PCT:.0}%."
            ));
        }
    }

    if !(facts.price_usd.is_some() || facts.liquidity_usd.is_some()) {
        verdict = escalate(verdict, SafetyVerdict::Unknown);
    } else {
        if !facts.security_checked {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("The security facts are unavailable.".to_owned());
        }
        if honeypot.is_some_and(|value| value.eq_ignore_ascii_case("unknown")) {
            verdict = escalate(verdict, SafetyVerdict::Caution);
            reasons.push("The honeypot status is unknown.".to_owned());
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
        if let Some(top10) = facts.top10_holder_pct {
            if top10 > CAUTION_TOP10_PCT {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("Top 10 holder concentration is high.".to_owned());
            }
        }
        if let Some(age) = facts.pool_age_days {
            if age < MIN_POOL_AGE_DAYS {
                verdict = escalate(verdict, SafetyVerdict::Caution);
                reasons.push("The oldest pool is less than a day old.".to_owned());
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
    fn cautions_on_unknown_honeypot_and_concentration() {
        let mut facts = base_facts();
        facts.is_honeypot = Some("unknown".to_owned());
        assert_eq!(check(facts).verdict, SafetyVerdict::Caution);

        let mut concentrated = base_facts();
        concentrated.top10_holder_pct = Some(45.0);
        assert_eq!(check(concentrated).verdict, SafetyVerdict::Caution);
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
