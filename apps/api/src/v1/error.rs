use serde::Serialize;
use serde_json::json;
use worker::{Response, Result};

#[derive(Debug)]
pub struct ApiError {
    pub(crate) status: u16,
    pub(crate) message: String,
}

impl ApiError {
    pub fn bad_request(message: impl Into<String>) -> Self {
        Self::new(400, message)
    }

    pub fn payload_too_large(message: impl Into<String>) -> Self {
        Self::new(413, message)
    }

    pub fn unauthorized(message: impl Into<String>) -> Self {
        Self::new(401, message)
    }

    pub fn unprocessable(message: impl Into<String>) -> Self {
        Self::new(422, message)
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(404, message)
    }

    pub fn upstream(message: impl Into<String>) -> Self {
        Self::new(502, message)
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(500, message)
    }

    fn new(status: u16, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }

    pub fn into_response(self) -> Result<Response> {
        Ok(Response::from_json(&json!({ "error": self.message }))?.with_status(self.status))
    }
}

pub fn ok<T: Serialize>(body: &T) -> Result<Response> {
    Response::from_json(body)
}
