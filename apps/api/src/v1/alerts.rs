use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use thepasar_core::{SafetyCheck, SafetyVerdict, TokenFacts};
use worker::{console_warn, Env};

use crate::coingecko::PriceClient;

const DEFAULT_WEB_BASE_URL: &str = "https://watch.thepasar.com";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RuleCondition {
    pub metric: String,
    pub operator: String,
    pub value: f64,
}

fn escape_html(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(ch),
        }
    }
    out
}

fn encode_component(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

fn short_mint(address: &str) -> String {
    let chars: Vec<char> = address.chars().collect();
    if chars.len() <= 13 {
        return address.to_owned();
    }
    let head: String = chars[..6].iter().collect();
    let tail: String = chars[chars.len() - 6..].iter().collect();
    format!("{head}...{tail}")
}

fn format_price(value: f64) -> String {
    if value.abs() >= 1.0 {
        format!("${value:.2}")
    } else {
        format!("${value:.8}")
    }
}

fn compact_usd(value: f64) -> String {
    let abs = value.abs();
    if abs >= 1_000_000.0 {
        let millions = value / 1_000_000.0;
        if millions.abs() >= 10.0 {
            format!("${millions:.0}M")
        } else {
            format!("${millions:.1}M")
        }
    } else if abs >= 1_000.0 {
        format!("${:.0}K", value / 1_000.0)
    } else {
        format!("${value:.0}")
    }
}

fn format_rule_value(metric: &str, value: f64) -> String {
    match metric {
        "price" => format_price(value),
        "change_24h" => format!("{value:+.1}%"),
        "liquidity_usd" => compact_usd(value),
        "top10_holder_pct" => format!("{value:.1}%"),
        _ => format!("{value:.2}"),
    }
}

fn metric_label(metric: &str) -> &str {
    match metric {
        "price" => "price",
        "change_24h" => "24h change",
        "liquidity_usd" => "liquidity",
        "top10_holder_pct" => "top 10",
        other => other,
    }
}

fn operator_label(operator: &str) -> &str {
    match operator {
        "lt" => "<",
        "lte" => "<=",
        "gt" => ">",
        "gte" => ">=",
        other => other,
    }
}

fn verdict_label(verdict: SafetyVerdict) -> &'static str {
    match verdict {
        SafetyVerdict::LooksOk => "Looks OK",
        SafetyVerdict::Caution => "Caution",
        SafetyVerdict::Avoid => "Avoid",
        SafetyVerdict::Unknown => "Unknown",
    }
}

fn token_line(address: &str, check: Option<&SafetyCheck>) -> String {
    let mint = escape_html(&short_mint(address));
    let Some(check) = check else {
        return mint;
    };
    let facts: &TokenFacts = &check.evidence;
    let symbol = facts
        .symbol
        .as_deref()
        .filter(|value| !value.is_empty())
        .map(|value| format!("${value}"));
    let name = facts
        .name
        .as_deref()
        .filter(|value| !value.is_empty())
        .map(str::to_owned);
    let mut parts: Vec<String> = Vec::new();
    if let Some(symbol) = symbol {
        parts.push(escape_html(&symbol));
    }
    if let Some(name) = name {
        parts.push(escape_html(&name));
    }
    parts.push(mint);
    parts.join(" · ")
}

fn safety_line(check: &SafetyCheck) -> String {
    let mut line = format!("Safety: {}", verdict_label(check.verdict));
    if let Some(reason) = check.reasons.first() {
        line.push_str(" - ");
        line.push_str(&escape_html(reason));
    }
    line
}

fn evidence_line(check: &SafetyCheck) -> Option<String> {
    if check.evidence_hash.is_empty() {
        return None;
    }
    let chars: Vec<char> = check.evidence_hash.chars().collect();
    if chars.len() > 12 {
        let prefix: String = chars[..12].iter().collect();
        Some(format!("Evidence {prefix}..."))
    } else {
        Some(format!("Evidence {}", escape_html(&check.evidence_hash)))
    }
}

fn market_line(snapshot: &Value) -> String {
    let mut parts = Vec::new();
    if let Some(price) = snapshot.get("price").and_then(Value::as_f64) {
        parts.push(format!("Price {}", format_price(price)));
    }
    if let Some(change) = snapshot.get("change_24h").and_then(Value::as_f64) {
        parts.push(format!("24h {change:+.1}%"));
    }
    if let Some(liquidity) = snapshot.get("liquidity_usd").and_then(Value::as_f64) {
        parts.push(format!("Liquidity {}", compact_usd(liquidity)));
    }
    if let Some(top10) = snapshot.get("top10_holder_pct").and_then(Value::as_f64) {
        parts.push(format!("Top 10 {top10:.1}%"));
    }
    parts.join(" · ")
}

fn rule_line(condition: &RuleCondition, snapshot: &Value) -> String {
    let threshold = format_rule_value(&condition.metric, condition.value);
    let actual = snapshot
        .get(&condition.metric)
        .and_then(Value::as_f64)
        .map(|value| format_rule_value(&condition.metric, value))
        .unwrap_or_else(|| "unavailable".to_owned());
    format!(
        "Rule: {} {} {} (actual {})",
        escape_html(metric_label(&condition.metric)),
        escape_html(operator_label(&condition.operator)),
        threshold,
        actual
    )
}

fn cta_line(web_base_url: &str, address: &str, check: Option<&SafetyCheck>) -> String {
    format!(
        "<a href=\"{}\">Open in Pasar Watch →</a>",
        escape_html(&deep_link_with_evidence(
            web_base_url,
            address,
            check.map(|check| check.evidence_hash.as_str()),
        ))
    )
}

fn push_enrichment(lines: &mut Vec<String>, check: Option<&SafetyCheck>) {
    if let Some(check) = check {
        lines.push(safety_line(check));
        if let Some(evidence) = evidence_line(check) {
            lines.push(evidence);
        }
    }
}

pub fn watch_rule_alert_html(
    web_base_url: &str,
    address: &str,
    condition: Option<&RuleCondition>,
    snapshot: &Value,
    check: Option<&SafetyCheck>,
    test: bool,
) -> String {
    let mut lines = vec!["Pasar Watch: rule matched".to_owned()];
    if test {
        lines.push("Test alert · sample watch rule".to_owned());
    }
    lines.push(token_line(address, check));
    if let Some(condition) = condition {
        lines.push(rule_line(condition, snapshot));
    }
    if let Some(check) = check {
        lines.push(safety_line(check));
    }
    let market = market_line(snapshot);
    if !market.is_empty() {
        lines.push(market);
    }
    if let Some(check) = check {
        if let Some(evidence) = evidence_line(check) {
            lines.push(evidence);
        }
    }
    lines.push(cta_line(web_base_url, address, check));
    lines.push(
        "Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's.".to_owned(),
    );
    lines.join("\n")
}

pub struct StrategyEntryAlert<'a> {
    pub web_base_url: &'a str,
    pub name: &'a str,
    pub address: &'a str,
    pub price: f64,
    pub signals: &'a [String],
    pub filters: &'a [String],
    pub filter_note: &'a str,
    pub check: Option<&'a SafetyCheck>,
}

pub fn strategy_entry_alert_html(alert: &StrategyEntryAlert<'_>) -> String {
    let StrategyEntryAlert {
        web_base_url,
        name,
        address,
        price,
        signals,
        filters,
        filter_note,
        check,
    } = alert;
    let price = *price;
    let check = *check;
    let mut lines = vec![
        "ThePasar strategy ENTRY".to_owned(),
        escape_html(name),
        format!("{} at ${price:.8}", token_line(address, check)),
    ];
    let signal_text = if signals.is_empty() {
        "—".to_owned()
    } else {
        signals
            .iter()
            .map(|signal| escape_html(signal))
            .collect::<Vec<_>>()
            .join(", ")
    };
    let filter_text = if filters.is_empty() {
        "—".to_owned()
    } else {
        filters
            .iter()
            .map(|filter| escape_html(filter))
            .collect::<Vec<_>>()
            .join(", ")
    };
    lines.push(format!(
        "Signals: {signal_text} · filters: {filter_text}{}",
        escape_html(filter_note)
    ));
    push_enrichment(&mut lines, check);
    lines.push(cta_line(web_base_url, address, check));
    lines.push("Data by Coingecko API.".to_owned());
    lines.join("\n")
}

pub fn strategy_exit_alert_html(
    web_base_url: &str,
    name: &str,
    address: &str,
    price: f64,
    reason: &str,
    return_pct: Option<f64>,
    check: Option<&SafetyCheck>,
) -> String {
    let mut lines = vec![
        "ThePasar strategy EXIT".to_owned(),
        escape_html(name),
        format!("{} at ${price:.8}", token_line(address, check)),
    ];
    let return_text = return_pct
        .map(|value| format!(" · return {value:+.2}%"))
        .unwrap_or_default();
    lines.push(format!("Reason: {}{return_text}", escape_html(reason)));
    push_enrichment(&mut lines, check);
    lines.push(cta_line(web_base_url, address, check));
    lines.push("Data by Coingecko API.".to_owned());
    lines.join("\n")
}

pub fn link_confirmation_html(web_base_url: &str) -> String {
    format!(
        "Pasar Watch is linked. Rule and strategy alerts will arrive here.\n<a href=\"{}/\">Open Pasar Watch →</a>",
        escape_html(web_base_url.trim_end_matches('/'))
    )
}

pub fn deep_link_with_evidence(
    web_base_url: &str,
    address: &str,
    evidence_hash: Option<&str>,
) -> String {
    let base = web_base_url.trim_end_matches('/');
    let mut link = format!("{base}/?token={}&view=safety", encode_component(address));
    if let Some(hash) = evidence_hash.filter(|hash| !hash.is_empty()) {
        link.push_str("&evidence=");
        link.push_str(&encode_component(hash));
    }
    link
}

pub fn message_body(chat_id: &str, text: &str) -> Value {
    json!({
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": true,
    })
}

pub fn web_base_url(env: &Env) -> String {
    env.var("WEB_BASE_URL")
        .map(|value| value.to_string())
        .ok()
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| DEFAULT_WEB_BASE_URL.to_owned())
}

pub async fn enrich_token(env: &Env, address: &str) -> Option<SafetyCheck> {
    match PriceClient::from_env(env).fetch_token_facts(address).await {
        Ok(facts) => Some(thepasar_core::check(facts)),
        Err(err) => {
            console_warn!("telegram alert enrichment failed for {address}: {err}");
            None
        }
    }
}

pub async fn cached_enrichment(
    env: &Env,
    cache: &mut HashMap<String, Option<SafetyCheck>>,
    address: &str,
) -> Option<SafetyCheck> {
    if !cache.contains_key(address) {
        let value = enrich_token(env, address).await;
        cache.insert(address.to_owned(), value);
    }
    cache.get(address).cloned().flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    use thepasar_core::safety::check;

    const BONK: &str = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
    const BASE: &str = "https://watch.thepasar.com";

    fn bonk_facts() -> TokenFacts {
        TokenFacts {
            address: BONK.to_owned(),
            name: Some("Bonk".to_owned()),
            symbol: Some("Bonk".to_owned()),
            price_usd: Some(0.00000175),
            change_24h: Some(-5.4),
            liquidity_usd: Some(621_000.0),
            top10_holder_pct: Some(40.3467),
            security_checked: true,
            observed_at: 1_766_000_000,
            ..Default::default()
        }
    }

    fn bonk_check() -> SafetyCheck {
        check(bonk_facts())
    }

    fn bonk_snapshot() -> Value {
        json!({
            "price": 0.00000175,
            "change_24h": -5.4,
            "liquidity_usd": 621_000.0,
            "top10_holder_pct": 40.3467,
        })
    }

    #[test]
    fn watch_rule_alert_has_receipt_fields_and_escaped_html() {
        let facts = TokenFacts {
            name: Some("Bonk & <Friends>".to_owned()),
            symbol: Some("B&<".to_owned()),
            ..bonk_facts()
        };
        let checked = check(facts);
        let condition = RuleCondition {
            metric: "price".to_owned(),
            operator: "lte".to_owned(),
            value: 0.0000018,
        };
        let html = watch_rule_alert_html(
            BASE,
            BONK,
            Some(&condition),
            &bonk_snapshot(),
            Some(&checked),
            false,
        );

        assert!(html.contains("Pasar Watch: rule matched"));
        assert!(html.contains("$B&amp;&lt;"));
        assert!(html.contains("Bonk &amp; &lt;Friends&gt;"));
        assert!(html.contains("DezXAZ...pPB263"));
        assert!(html.contains("Rule: price &lt;= $0.00000180 (actual $0.00000175)"));
        assert!(
            html.contains("Safety: Caution - Top 10 holder concentration excluding LP is high.")
        );
        assert!(html.contains("Price $0.00000175 · 24h -5.4% · Liquidity $621K · Top 10 40.3%"));
        assert!(html.contains("Evidence "));
        assert!(html.contains(&format!(
            "href=\"https://watch.thepasar.com/?token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&amp;view=safety&amp;evidence={}\"",
            checked.evidence_hash
        )));
        assert!(html.contains("Open in Pasar Watch →"));
        assert!(html.contains(
            "Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's."
        ));
        assert!(!html.contains("<Friends>"));
        assert!(!html.contains("&view=safety"));
    }

    #[test]
    fn watch_rule_alert_degrades_without_enrichment() {
        let condition = RuleCondition {
            metric: "price".to_owned(),
            operator: "gt".to_owned(),
            value: 0.0000015,
        };
        let html =
            watch_rule_alert_html(BASE, BONK, Some(&condition), &bonk_snapshot(), None, true);
        assert!(html.contains("Test alert"));
        assert!(html.contains("DezXAZ...pPB263"));
        assert!(!html.contains("Safety:"));
        assert!(!html.contains("Evidence "));
        assert!(html.contains("Open in Pasar Watch →"));
    }

    #[test]
    fn deep_link_url_encodes_and_escapes_mint() {
        let link = deep_link_with_evidence(BASE, "mint&x=<y> middle", None);
        assert!(link.ends_with("?token=mint%26x%3D%3Cy%3E%20middle&view=safety"));
        let html = watch_rule_alert_html(BASE, "mint&x=<y>", None, &json!({}), None, false);
        assert!(html.contains("mint&amp;x=&lt;y&gt;"));
        assert!(html.contains("&amp;view=safety"));
        assert!(!html.contains("mint&x=<y>"));
    }

    #[test]
    fn deep_link_carries_the_alert_evidence_hash() {
        let checked = bonk_check();
        let hash = checked.evidence_hash.clone();
        let link = deep_link_with_evidence(BASE, BONK, Some(&hash));
        assert_eq!(
            link,
            format!("{BASE}/?token={BONK}&view=safety&evidence={hash}")
        );
        assert_eq!(
            deep_link_with_evidence(BASE, BONK, Some("")),
            deep_link_with_evidence(BASE, BONK, None)
        );

        let html = watch_rule_alert_html(BASE, BONK, None, &json!({}), Some(&checked), false);
        assert!(html.contains(&format!("&amp;evidence={hash}")));
    }

    #[test]
    fn strategy_entry_and_exit_escape_long_names_and_include_safety() {
        let checked = bonk_check();
        let long_name =
            "Trend, Momentum & <Confirmation> — a deliberately long strategy name that still fits";
        let entry = strategy_entry_alert_html(&StrategyEntryAlert {
            web_base_url: BASE,
            name: long_name,
            address: BONK,
            price: 0.07861701,
            signals: &["ema_cross".to_owned(), "macd_hist".to_owned()],
            filters: &["atr_stop".to_owned()],
            filter_note: " (liquidity filter skipped: no pool reserve)",
            check: Some(&checked),
        });
        assert!(entry.starts_with("ThePasar strategy ENTRY"));
        assert!(entry.contains("Trend, Momentum &amp; &lt;Confirmation&gt;"));
        assert!(entry.contains("$Bonk · Bonk · DezXAZ...pPB263 at $0.07861701"));
        assert!(entry.contains("Signals: ema_cross, macd_hist · filters: atr_stop"));
        assert!(entry.contains("liquidity filter skipped"));
        assert!(
            entry.contains("Safety: Caution - Top 10 holder concentration excluding LP is high.")
        );
        assert!(entry.contains("Evidence "));
        assert!(entry.contains("Open in Pasar Watch →"));
        assert!(entry.contains("Data by Coingecko API."));
        assert!(!entry.contains("<Confirmation>"));

        let exit = strategy_exit_alert_html(
            BASE,
            "Trend & <Momentum>",
            BONK,
            0.08045392,
            "ATR stop",
            Some(-2.38),
            Some(&checked),
        );
        assert!(exit.starts_with("ThePasar strategy EXIT"));
        assert!(exit.contains("Trend &amp; &lt;Momentum&gt;"));
        assert!(exit.contains("Reason: ATR stop · return -2.38%"));
        assert!(
            exit.contains("Safety: Caution - Top 10 holder concentration excluding LP is high.")
        );
        assert!(exit.contains("Open in Pasar Watch →"));
        assert!(!exit.contains("<Momentum>"));
    }

    #[test]
    fn link_confirmation_uses_web_base_and_open_link() {
        let html = link_confirmation_html("https://watch.thepasar.com/");
        assert_eq!(
            html,
            "Pasar Watch is linked. Rule and strategy alerts will arrive here.\n<a href=\"https://watch.thepasar.com/\">Open Pasar Watch →</a>"
        );
    }

    #[test]
    fn message_body_uses_html_parse_mode_and_no_preview() {
        let body = message_body("42", "<b>hello</b>");
        assert_eq!(body["chat_id"], "42");
        assert_eq!(body["text"], "<b>hello</b>");
        assert_eq!(body["parse_mode"], "HTML");
        assert_eq!(body["disable_web_page_preview"], true);
    }
}
