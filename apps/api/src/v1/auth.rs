use std::cell::RefCell;

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use p256::ecdsa::signature::Verifier;
use p256::ecdsa::{Signature, VerifyingKey};
use p256::{EncodedPoint, FieldBytes};
use serde::Deserialize;
use serde_json::Value;
use worker::{Date, Env, Error, Fetch, Method, Request, Result};

#[derive(Debug, Clone, Deserialize)]
pub struct Claims {
    pub sub: String,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub aud: Option<Value>,
    #[serde(default)]
    pub exp: Option<u64>,
    #[serde(default)]
    pub iss: Option<String>,
}

fn decode_b64(value: &str) -> Result<Vec<u8>> {
    URL_SAFE_NO_PAD
        .decode(value)
        .map_err(|err| Error::RustError(format!("invalid base64url: {err}")))
}

fn bearer(req: &Request) -> Result<String> {
    req.headers()
        .get("authorization")?
        .and_then(|value| value.strip_prefix("Bearer ").map(str::to_owned))
        .ok_or_else(|| Error::RustError("missing bearer token".to_owned()))
}

fn audience_ok(aud: Option<&Value>, app_id: &str) -> bool {
    match aud {
        Some(Value::String(value)) => value == app_id,
        Some(Value::Array(values)) => values.iter().any(|value| value.as_str() == Some(app_id)),
        _ => false,
    }
}

fn find_key(jwks: &Value, kid: &str) -> Result<VerifyingKey> {
    let keys = jwks
        .get("keys")
        .and_then(Value::as_array)
        .ok_or_else(|| Error::RustError("jwks has no keys".to_owned()))?;
    let key = keys
        .iter()
        .find(|key| key.get("kid").and_then(Value::as_str) == Some(kid))
        .ok_or_else(|| Error::RustError(format!("jwks has no key {kid}")))?;

    let x = decode_b64(
        key.get("x")
            .and_then(Value::as_str)
            .ok_or_else(|| Error::RustError("key has no x".to_owned()))?,
    )?;
    let y = decode_b64(
        key.get("y")
            .and_then(Value::as_str)
            .ok_or_else(|| Error::RustError("key has no y".to_owned()))?,
    )?;
    if x.len() != 32 || y.len() != 32 {
        return Err(Error::RustError(
            "key coordinates must be 32 bytes".to_owned(),
        ));
    }

    let point = EncodedPoint::from_affine_coordinates(
        FieldBytes::from_slice(&x),
        FieldBytes::from_slice(&y),
        false,
    );
    VerifyingKey::from_encoded_point(&point)
        .map_err(|err| Error::RustError(format!("invalid p256 key: {err}")))
}

fn verify(key: &VerifyingKey, header: &str, payload: &str, signature: &[u8]) -> Result<()> {
    let signature = Signature::from_slice(signature)
        .map_err(|err| Error::RustError(format!("invalid signature: {err}")))?;
    key.verify(format!("{header}.{payload}").as_bytes(), &signature)
        .map_err(|err| Error::RustError(format!("signature rejected: {err}")))
}

thread_local! {
    static JWKS_CACHE: RefCell<Option<(Value, u64)>> = const { RefCell::new(None) };
}

async fn fetch_jwks(env: &Env) -> Result<Value> {
    let now = Date::now().as_millis();
    let cached = JWKS_CACHE.with(|cache| {
        cache
            .borrow()
            .as_ref()
            .filter(|(_, expires_at)| *expires_at > now)
            .map(|(jwks, _)| jwks.clone())
    });
    if let Some(jwks) = cached {
        return Ok(jwks);
    }

    let url = env.var("PRIVY_JWKS_URL")?.to_string();
    let request = Request::new(&url, Method::Get)?;
    let mut response = Fetch::Request(request).send().await?;
    let status = response.status_code();
    if !(200..300).contains(&status) {
        return Err(Error::RustError(format!("jwks fetch returned {status}")));
    }
    let jwks: Value = response.json().await?;
    JWKS_CACHE.with(|cache| {
        *cache.borrow_mut() = Some((jwks.clone(), now + 300_000));
    });
    Ok(jwks)
}

/// Verify the Privy access token and return its claims.
pub async fn require(req: &Request, env: &Env) -> Result<Claims> {
    let token = bearer(req)?;
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return Err(Error::RustError("malformed token".to_owned()));
    }
    let (header_b64, payload_b64, signature_b64) = (parts[0], parts[1], parts[2]);

    let header: Value = serde_json::from_slice(&decode_b64(header_b64)?)?;
    if header.get("alg").and_then(Value::as_str) != Some("ES256") {
        return Err(Error::RustError("unsupported token alg".to_owned()));
    }
    let kid = header
        .get("kid")
        .and_then(Value::as_str)
        .ok_or_else(|| Error::RustError("token has no kid".to_owned()))?;

    let claims: Claims = serde_json::from_slice(&decode_b64(payload_b64)?)?;
    if claims.iss.as_deref() != Some("privy.io") {
        return Err(Error::RustError("wrong token issuer".to_owned()));
    }
    let app_id = env.var("PRIVY_APP_ID")?.to_string();
    if !audience_ok(claims.aud.as_ref(), &app_id) {
        return Err(Error::RustError("wrong token audience".to_owned()));
    }
    if let Some(exp) = claims.exp {
        let now = Date::now().as_millis() / 1_000;
        if exp < now {
            return Err(Error::RustError("token expired".to_owned()));
        }
    }

    let jwks = fetch_jwks(env).await?;
    let key = find_key(&jwks, kid)?;
    verify(&key, header_b64, payload_b64, &decode_b64(signature_b64)?)?;
    Ok(claims)
}

#[cfg(test)]
mod tests {
    use super::*;
    use p256::ecdsa::signature::Signer;
    use p256::ecdsa::SigningKey;

    #[test]
    fn verifies_a_privy_shaped_es256_token() {
        let signing_key = SigningKey::from_slice(&[7u8; 32]).expect("valid scalar");
        let verifying_key = signing_key.verifying_key();
        let point = verifying_key.to_encoded_point(false);
        let x = URL_SAFE_NO_PAD.encode(point.x().expect("x"));
        let y = URL_SAFE_NO_PAD.encode(point.y().expect("y"));

        let header = URL_SAFE_NO_PAD.encode(br#"{"alg":"ES256","kid":"test"}"#);
        let payload = URL_SAFE_NO_PAD.encode(
            br#"{"sub":"did:privy:test","iss":"privy.io","aud":"app_test","exp":9999999999}"#,
        );
        let message = format!("{header}.{payload}");
        let signature: p256::ecdsa::Signature = signing_key.sign(message.as_bytes());
        let signature = URL_SAFE_NO_PAD.encode(signature.to_bytes());

        let jwks: Value = serde_json::from_value(serde_json::json!({
            "keys": [{ "kid": "test", "x": x, "y": y }]
        }))
        .expect("jwks");
        let key = find_key(&jwks, "test").expect("key");
        verify(
            &key,
            &header,
            &payload,
            &decode_b64(&signature).expect("sig"),
        )
        .expect("verify");
        assert!(verify(&key, &header, &payload, &[0u8; 64]).is_err());
    }

    #[test]
    fn checks_audience_shapes() {
        assert!(audience_ok(Some(&Value::String("app".into())), "app"));
        assert!(audience_ok(
            Some(&serde_json::json!(["other", "app"])),
            "app"
        ));
        assert!(!audience_ok(Some(&serde_json::json!(["other"])), "app"));
    }
}
