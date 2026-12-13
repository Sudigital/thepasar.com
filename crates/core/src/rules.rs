//! A small, dependency-free JSON Logic subset.
//!
//! Rules are user-owned JSON documents. Supported operators:
//! `var`, `and`/`all`, `or`/`any`, `!`/`not`, `==`, `!=`, `>`, `>=`, `<`, `<=`,
//! `in`, `between`, `if`, `exists`, and `missing`.
//!
//! We intentionally do not embed GoRules ZEN in the Worker: the `zen-engine`
//! crate pulls `rquickjs` and SWC (native/C dependencies), while this crate must
//! compile to `wasm32-unknown-unknown` and stay small enough for Workers.
//! The operator surface here is stable and can be swapped behind the same
//! `evaluate`/`validate` functions later.

use serde_json::Value;
use thiserror::Error;

const MAX_DEPTH: usize = 32;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum RuleError {
    #[error("rule must be a boolean or a JSON object expression")]
    InvalidRule,
    #[error("operator object must have exactly one key, found {0}")]
    AmbiguousOperator(usize),
    #[error("unsupported operator `{0}`")]
    UnsupportedOperator(String),
    #[error("operator `{op}` expects {expected}, found {actual}")]
    Arity {
        op: String,
        expected: &'static str,
        actual: usize,
    },
    #[error("rule nesting exceeds {MAX_DEPTH} levels")]
    TooDeep,
}

/// Statically validates rule structure, including branches that evaluation
/// would short-circuit.
pub fn validate(rule: &Value) -> Result<(), RuleError> {
    match rule {
        Value::Bool(_) | Value::Object(_) => validate_expr(rule, 0),
        _ => Err(RuleError::InvalidRule),
    }
}

/// Evaluates a rule against input data and returns its truthiness.
pub fn evaluate(rule: &Value, data: &Value) -> Result<bool, RuleError> {
    match rule {
        Value::Bool(_) | Value::Object(_) => Ok(truthy(&eval_expr(rule, data, 0)?)),
        _ => Err(RuleError::InvalidRule),
    }
}

fn validate_expr(rule: &Value, depth: usize) -> Result<(), RuleError> {
    if depth > MAX_DEPTH {
        return Err(RuleError::TooDeep);
    }

    let Value::Object(map) = rule else {
        return Ok(());
    };

    if map.len() != 1 {
        return Err(RuleError::AmbiguousOperator(map.len()));
    }

    let (operator, args) = map.iter().next().expect("length checked above");
    let op = operator.as_str();

    match op {
        "var" => validate_var(args),
        "and" | "all" | "or" | "any" => {
            for item in expect_args(op, args)? {
                validate_expr(item, depth + 1)?;
            }
            Ok(())
        }
        "!" | "not" | "exists" | "missing" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 1)?;
            validate_expr(&items[0], depth + 1)
        }
        "==" | "!=" | ">" | ">=" | "<" | "<=" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 2)?;
            validate_expr(&items[0], depth + 1)?;
            validate_expr(&items[1], depth + 1)
        }
        "in" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 2)?;
            validate_expr(&items[0], depth + 1)?;
            // The right-hand side is usually a literal array (haystack).
            if items[1].is_object() {
                validate_expr(&items[1], depth + 1)?;
            }
            Ok(())
        }
        "between" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 3)?;
            for item in items {
                validate_expr(item, depth + 1)?;
            }
            Ok(())
        }
        "if" => {
            let items = expect_args(op, args)?;
            if !(2..=3).contains(&items.len()) {
                return Err(RuleError::Arity {
                    op: op.to_owned(),
                    expected: "2 or 3 arguments",
                    actual: items.len(),
                });
            }
            for item in items {
                validate_expr(item, depth + 1)?;
            }
            Ok(())
        }
        other => Err(RuleError::UnsupportedOperator(other.to_owned())),
    }
}

fn validate_var(args: &Value) -> Result<(), RuleError> {
    match args {
        Value::String(_) => Ok(()),
        Value::Array(items) if items.len() == 1 || items.len() == 2 => {
            if items[0].is_string() {
                Ok(())
            } else {
                Err(RuleError::Arity {
                    op: "var".to_owned(),
                    expected: "a string path as the first item",
                    actual: items.len(),
                })
            }
        }
        Value::Array(items) => Err(RuleError::Arity {
            op: "var".to_owned(),
            expected: "a string path or [path, default]",
            actual: items.len(),
        }),
        _ => Err(RuleError::Arity {
            op: "var".to_owned(),
            expected: "a string path or [path, default]",
            actual: 0,
        }),
    }
}

fn eval_expr(rule: &Value, data: &Value, depth: usize) -> Result<Value, RuleError> {
    if depth > MAX_DEPTH {
        return Err(RuleError::TooDeep);
    }

    let Value::Object(map) = rule else {
        return Ok(rule.clone());
    };

    if map.len() != 1 {
        return Err(RuleError::AmbiguousOperator(map.len()));
    }

    let (operator, args) = map.iter().next().expect("length checked above");
    let op = operator.as_str();

    match op {
        "var" => resolve_var(args, data),
        "and" | "all" => {
            for item in expect_args(op, args)? {
                if !truthy(&eval_expr(item, data, depth + 1)?) {
                    return Ok(Value::Bool(false));
                }
            }
            Ok(Value::Bool(true))
        }
        "or" | "any" => {
            for item in expect_args(op, args)? {
                if truthy(&eval_expr(item, data, depth + 1)?) {
                    return Ok(Value::Bool(true));
                }
            }
            Ok(Value::Bool(false))
        }
        "!" | "not" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 1)?;
            Ok(Value::Bool(!truthy(&eval_expr(
                &items[0],
                data,
                depth + 1,
            )?)))
        }
        "==" | "!=" | ">" | ">=" | "<" | "<=" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 2)?;
            let lhs = eval_expr(&items[0], data, depth + 1)?;
            let rhs = eval_expr(&items[1], data, depth + 1)?;
            Ok(Value::Bool(compare(op, &lhs, &rhs)))
        }
        "in" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 2)?;
            let needle = eval_expr(&items[0], data, depth + 1)?;
            let haystack = eval_expr(&items[1], data, depth + 1)?;
            let matched = match &haystack {
                Value::Array(values) => values.iter().any(|value| values_equal(&needle, value)),
                Value::String(text) => needle.as_str().is_some_and(|needle| text.contains(needle)),
                _ => false,
            };
            Ok(Value::Bool(matched))
        }
        "between" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 3)?;
            let value = eval_expr(&items[0], data, depth + 1)?;
            let low = eval_expr(&items[1], data, depth + 1)?;
            let high = eval_expr(&items[2], data, depth + 1)?;
            let matched = match (value.as_f64(), low.as_f64(), high.as_f64()) {
                (Some(value), Some(low), Some(high)) => value >= low && value <= high,
                _ => false,
            };
            Ok(Value::Bool(matched))
        }
        "if" => {
            let items = expect_args(op, args)?;
            if !(2..=3).contains(&items.len()) {
                return Err(RuleError::Arity {
                    op: op.to_owned(),
                    expected: "2 or 3 arguments",
                    actual: items.len(),
                });
            }
            if truthy(&eval_expr(&items[0], data, depth + 1)?) {
                eval_expr(&items[1], data, depth + 1)
            } else if let Some(otherwise) = items.get(2) {
                eval_expr(otherwise, data, depth + 1)
            } else {
                Ok(Value::Null)
            }
        }
        "exists" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 1)?;
            Ok(Value::Bool(
                !eval_expr(&items[0], data, depth + 1)?.is_null(),
            ))
        }
        "missing" => {
            let items = expect_args(op, args)?;
            expect_len(op, items, 1)?;
            Ok(Value::Bool(
                eval_expr(&items[0], data, depth + 1)?.is_null(),
            ))
        }
        other => Err(RuleError::UnsupportedOperator(other.to_owned())),
    }
}

fn resolve_var(args: &Value, data: &Value) -> Result<Value, RuleError> {
    let (path, fallback) = match args {
        Value::String(path) => (path.as_str(), None),
        Value::Array(items) if items.len() == 1 || items.len() == 2 => {
            let Some(path) = items[0].as_str() else {
                return Err(RuleError::Arity {
                    op: "var".to_owned(),
                    expected: "a string path as the first item",
                    actual: items.len(),
                });
            };
            (path, items.get(1))
        }
        _ => {
            return Err(RuleError::Arity {
                op: "var".to_owned(),
                expected: "a string path or [path, default]",
                actual: 0,
            })
        }
    };

    Ok(lookup(data, path)
        .cloned()
        .or_else(|| fallback.cloned())
        .unwrap_or(Value::Null))
}

fn lookup<'a>(data: &'a Value, path: &str) -> Option<&'a Value> {
    if path.is_empty() {
        return Some(data);
    }

    let mut current = data;
    for segment in path.split('.') {
        current = match current {
            Value::Object(map) => map.get(segment)?,
            Value::Array(items) => items.get(segment.parse::<usize>().ok()?)?,
            _ => return None,
        };
    }
    Some(current)
}

fn expect_args<'a>(op: &str, args: &'a Value) -> Result<&'a [Value], RuleError> {
    args.as_array()
        .map(Vec::as_slice)
        .ok_or_else(|| RuleError::Arity {
            op: op.to_owned(),
            expected: "an array of arguments",
            actual: 0,
        })
}

fn expect_len(op: &str, args: &[Value], expected: usize) -> Result<(), RuleError> {
    if args.len() == expected {
        Ok(())
    } else {
        Err(RuleError::Arity {
            op: op.to_owned(),
            expected: match expected {
                1 => "1 argument",
                2 => "2 arguments",
                3 => "3 arguments",
                _ => "a fixed number of arguments",
            },
            actual: args.len(),
        })
    }
}

fn compare(op: &str, lhs: &Value, rhs: &Value) -> bool {
    match op {
        "==" => values_equal(lhs, rhs),
        "!=" => !values_equal(lhs, rhs),
        _ => match (lhs.as_f64(), rhs.as_f64()) {
            (Some(lhs), Some(rhs)) => match op {
                ">" => lhs > rhs,
                ">=" => lhs >= rhs,
                "<" => lhs < rhs,
                "<=" => lhs <= rhs,
                _ => false,
            },
            _ => false,
        },
    }
}

fn values_equal(lhs: &Value, rhs: &Value) -> bool {
    match (lhs.as_f64(), rhs.as_f64()) {
        (Some(lhs), Some(rhs)) => lhs == rhs,
        _ => lhs == rhs,
    }
}

fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(value) => *value,
        Value::Number(number) => number.as_f64().is_some_and(|value| value != 0.0),
        Value::String(text) => !text.is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(_) => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn resolves_nested_object_and_array_paths() {
        let data = json!({
            "market_data": { "current_price": { "usd": 145.5 } },
            "tags": ["layer-1", "payments"]
        });

        let rule = json!({ "<": [{ "var": "market_data.current_price.usd" }, 150] });
        assert!(evaluate(&rule, &data).unwrap());

        let rule = json!({ "==": [{ "var": "tags.1" }, "payments"] });
        assert!(evaluate(&rule, &data).unwrap());
    }

    #[test]
    fn supports_var_defaults_and_missing_fields() {
        let data = json!({ "price": 145 });

        let rule = json!({ "==": [{ "var": ["change_24h", -1] }, -1] });
        assert!(evaluate(&rule, &data).unwrap());

        let rule = json!({ "missing": [{ "var": "change_24h" }] });
        assert!(evaluate(&rule, &data).unwrap());

        let rule = json!({ "exists": [{ "var": "price" }] });
        assert!(evaluate(&rule, &data).unwrap());
    }

    #[test]
    fn evaluates_boolean_combinators() {
        let data = json!({ "price": 145, "change_24h": -6.2 });
        let rule = json!({
            "and": [
                { "<": [{ "var": "price" }, 150] },
                { "or": [
                    { "<=": [{ "var": "change_24h" }, -5] },
                    { ">": [{ "var": "price" }, 1_000] }
                ] }
            ]
        });

        assert!(evaluate(&rule, &data).unwrap());
        assert!(validate(&rule).is_ok());
    }

    #[test]
    fn short_circuits_but_validation_still_rejects_bad_branches() {
        let rule = json!({ "and": [false, { "bogus": [1] }] });

        assert!(!evaluate(&rule, &json!({})).unwrap());
        assert_eq!(
            validate(&rule),
            Err(RuleError::UnsupportedOperator("bogus".to_owned()))
        );
    }

    #[test]
    fn compares_numbers_and_strings() {
        let data = json!({ "price": 145, "asset": "bitcoin" });

        assert!(evaluate(&json!({ "==": [{ "var": "price" }, 145.0] }), &data).unwrap());
        assert!(evaluate(&json!({ "!=": [{ "var": "price" }, 146] }), &data).unwrap());
        assert!(evaluate(&json!({ "==": [{ "var": "asset" }, "bitcoin"] }), &data).unwrap());
        assert!(!evaluate(&json!({ ">": [{ "var": "asset" }, "bitcoin"] }), &data).unwrap());
    }

    #[test]
    fn supports_in_between_and_if() {
        let data = json!({ "price": 145, "asset": "bitcoin" });

        assert!(evaluate(
            &json!({ "in": [{ "var": "asset" }, ["bitcoin", "ethereum"]] }),
            &data
        )
        .unwrap());
        assert!(evaluate(&json!({ "in": ["bit", { "var": "asset" }] }), &data).unwrap());
        assert!(evaluate(&json!({ "between": [{ "var": "price" }, 100, 150] }), &data).unwrap());
        assert!(evaluate(
            &json!({ "if": [{ "<": [{ "var": "price" }, 150] }, true, false] }),
            &data
        )
        .unwrap());
    }

    #[test]
    fn rejects_malformed_operators() {
        assert_eq!(validate(&json!(true)), Ok(()));
        assert_eq!(validate(&json!([true])), Err(RuleError::InvalidRule));
        assert_eq!(
            validate(&json!({ "and": [true], "or": [true] })),
            Err(RuleError::AmbiguousOperator(2))
        );
        assert_eq!(
            validate(&json!({ "<": [1] })),
            Err(RuleError::Arity {
                op: "<".to_owned(),
                expected: "2 arguments",
                actual: 1,
            })
        );
        assert_eq!(
            validate(&json!({ "var": 42 })),
            Err(RuleError::Arity {
                op: "var".to_owned(),
                expected: "a string path or [path, default]",
                actual: 0,
            })
        );
    }

    #[test]
    fn enforces_depth_limit() {
        let mut rule = json!({ "var": "price" });
        for _ in 0..MAX_DEPTH + 2 {
            rule = json!({ "!": [rule] });
        }

        let data = json!({ "price": 145 });
        assert_eq!(evaluate(&rule, &data), Err(RuleError::TooDeep));
        assert_eq!(validate(&rule), Err(RuleError::TooDeep));
    }

    #[test]
    fn truthiness_matches_json_logic_conventions() {
        let cases = [
            (json!(false), false),
            (json!(true), true),
            (json!(0), false),
            (json!(1), true),
            (json!(""), false),
            (json!("x"), true),
            (json!([]), false),
            (json!([1]), true),
            (json!(null), false),
        ];

        for (value, expected) in cases {
            assert_eq!(truthy(&value), expected, "value: {value}");
        }
    }
}
