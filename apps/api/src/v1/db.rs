use serde_json::{json, Value};
use wasm_bindgen::JsValue;
use worker::{Env, Error, Fetch, Method, Request, RequestInit, Result};

pub struct Db {
    url: String,
    connection: String,
}

impl Db {
    pub fn from_env(env: &Env) -> Result<Self> {
        let connection = env.secret("DATABASE_URL")?.to_string();
        let parsed = url::Url::parse(&connection)
            .map_err(|err| Error::RustError(format!("invalid DATABASE_URL: {err}")))?;
        let host = parsed
            .host_str()
            .ok_or_else(|| Error::RustError("DATABASE_URL has no host".to_owned()))?;
        Ok(Self {
            url: format!("https://{host}/sql"),
            connection,
        })
    }

    /// Run one parameterized SQL statement over Neon's HTTP endpoint.
    pub async fn query(&self, sql: &str, params: Vec<Value>) -> Result<Vec<Value>> {
        let body = json!({ "query": sql, "params": params });
        let body = serde_json::to_string(&body)?;
        let mut init = RequestInit::new();
        init.with_method(Method::Post);
        init.with_body(Some(JsValue::from_str(&body)));
        let mut request = Request::new_with_init(&self.url, &init)?;
        {
            let headers = request.headers_mut()?;
            headers.set("content-type", "application/json")?;
            headers.set("neon-connection-string", &self.connection)?;
        }

        let mut response = Fetch::Request(request).send().await?;
        let status = response.status_code();
        if !(200..300).contains(&status) {
            let text = response.text().await.unwrap_or_default();
            return Err(Error::RustError(format!("neon returned {status}: {text}")));
        }

        let payload: Value = response.json().await?;
        payload
            .get("rows")
            .and_then(Value::as_array)
            .cloned()
            .ok_or_else(|| Error::RustError("neon response has no rows".to_owned()))
    }

    pub async fn ensure_user(&self, sub: &str, email: Option<&str>) -> Result<()> {
        self.query(
            "INSERT INTO users (id, email) VALUES ($1, $2) \
             ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email",
            vec![json!(sub), json!(email)],
        )
        .await?;
        Ok(())
    }
}
