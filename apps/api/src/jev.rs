use serde::Serialize;
use serde_json::{json, Value};
use worker::wasm_bindgen::JsValue;
use worker::{Date, Env, Error, Fetch, Method, Request, RequestInit, Result};

const TYPESAFE_URL: &str = "https://api.typesafe.ai/v1/systemone";
const MODEL: &str = "jev-latest";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JevDecision {
    pub kind: String,
    pub model: String,
    pub answer: Value,
    pub analyzed_at: u64,
}

pub struct JevClient {
    api_key: Option<String>,
}

impl JevClient {
    pub fn from_env(env: &Env) -> Self {
        let api_key = env
            .secret("TYPESAFE_API_KEY")
            .ok()
            .map(|value| value.to_string())
            .filter(|value| !value.is_empty());
        Self { api_key }
    }

    /// Ask TypeSafe JEV one question about `state`.
    pub async fn decide(&self, kind: &str, state: Value, question: Value) -> Result<JevDecision> {
        let key = self
            .api_key
            .as_ref()
            .ok_or_else(|| Error::RustError("JEV is not configured".to_owned()))?;
        let body = json!({
            "model": MODEL,
            "state": state,
            "questions": { "decision": question },
        });
        let mut init = RequestInit::new();
        init.with_method(Method::Post)
            .with_body(Some(JsValue::from_str(&body.to_string())));
        let mut request = Request::new_with_init(TYPESAFE_URL, &init)?;
        let headers = request.headers_mut()?;
        headers.set("accept", "application/json")?;
        headers.set("content-type", "application/json")?;
        headers.set("authorization", &format!("Bearer {key}"))?;

        let mut response = Fetch::Request(request).send().await?;
        if !(200..300).contains(&response.status_code()) {
            let status = response.status_code();
            let body = response.text().await.unwrap_or_default();
            return Err(Error::RustError(format!(
                "TypeSafe HTTP {status}: {}",
                body.chars().take(240).collect::<String>()
            )));
        }

        let payload: Value = response.json().await?;
        let answer = payload
            .pointer("/answers/decision")
            .cloned()
            .ok_or_else(|| Error::RustError("TypeSafe returned no decision".to_owned()))?;
        let model = payload
            .get("model")
            .and_then(Value::as_str)
            .unwrap_or(MODEL)
            .to_owned();

        Ok(JevDecision {
            kind: kind.to_owned(),
            model,
            answer,
            analyzed_at: Date::now().as_millis() / 1_000,
        })
    }
}
