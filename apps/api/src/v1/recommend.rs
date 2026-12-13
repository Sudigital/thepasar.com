use worker::{Request, Response, Result, RouteContext};

use super::auth;
use super::error::{ok, ApiError};
use crate::coingecko::PriceClient;

pub async fn recommendations(req: Request, ctx: RouteContext<()>) -> Result<Response> {
    if auth::require(&req, &ctx.env).await.is_err() {
        return ApiError::unauthorized("invalid token").into_response();
    }
    let client = PriceClient::from_env(&ctx.env);
    let openai_key = ctx
        .env
        .secret("OPENAI_API_KEY")
        .ok()
        .map(|value| value.to_string())
        .filter(|value| !value.is_empty());
    let data = client.fetch_recommendations(openai_key.as_deref()).await?;
    ok(&data)
}
