use worker::{Response, Result};

const ALLOWED_METHODS: &str = "GET, POST, PUT, DELETE, OPTIONS";

pub fn preflight(origin: &str) -> Result<Response> {
    let mut response = Response::empty()?.with_status(204);
    apply_cors(&mut response, origin)?;
    Ok(response)
}

pub fn apply_cors(response: &mut Response, origin: &str) -> Result<()> {
    let headers = response.headers_mut();
    headers.set("access-control-allow-origin", origin)?;
    headers.set("access-control-allow-methods", ALLOWED_METHODS)?;
    headers.set(
        "access-control-allow-headers",
        "authorization, content-type, x-internal-secret, x-telegram-bot-api-secret-token",
    )?;
    headers.set("access-control-max-age", "86400")?;
    headers.set("vary", "origin")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preflight_allows_put() {
        assert!(
            ALLOWED_METHODS
                .split(',')
                .map(str::trim)
                .any(|method| method == "PUT"),
            "{ALLOWED_METHODS}"
        );
    }
}
