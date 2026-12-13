use serde::Serialize;
use worker::{Request, Response, Result, RouteContext};

use super::error::ok;

#[derive(Serialize)]
struct Health {
    ok: bool,
    service: &'static str,
    version: &'static str,
}

pub async fn health(_req: Request, _ctx: RouteContext<()>) -> Result<Response> {
    ok(&Health {
        ok: true,
        service: "thepasar-api",
        version: env!("CARGO_PKG_VERSION"),
    })
}
