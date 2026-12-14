import {
  findPredictionHit,
  predictionEntryTime,
  predictionTargetInvalid,
} from "@/lib/prediction-markers";
import type {
  HistoryPoint,
  Prediction,
  RuleMetric,
  RuleOperator,
  WatchRule,
} from "@/lib/types";

export const RULE_METRIC_LABELS: Record<RuleMetric, string> = {
  price: "price",
  change_24h: "24h change",
  liquidity_usd: "liquidity",
  top10_holder_pct: "top 10 concentration",
};

export const RULE_OPERATOR_LABELS: Record<RuleOperator, string> = {
  lt: "drops below",
  lte: "is at most",
  gt: "rises above",
  gte: "is at least",
};

export function intervalLabel(seconds: number): string {
  return seconds < 3_600
    ? `every ${Math.round(seconds / 60)} min`
    : `every ${Math.round(seconds / 3_600)} h`;
}

export function horizonLabel(hours: number): string {
  if (hours === 24) {
    return "24h";
  }
  if (hours === 168) {
    return "7d";
  }
  return "30d";
}

export function ruleConditionLabel(rule: WatchRule): string {
  return `${RULE_OPERATOR_LABELS[rule.conditions.operator]} ${
    rule.conditions.value
  } ${RULE_METRIC_LABELS[rule.conditions.metric]}`;
}

export function ruleTriggered(
  rule: WatchRule,
  price: number | null,
): boolean | null {
  if (rule.conditions.metric !== "price" || price === null) {
    return null;
  }
  switch (rule.conditions.operator) {
    case "lt":
      return price < rule.conditions.value;
    case "lte":
      return price <= rule.conditions.value;
    case "gt":
      return price > rule.conditions.value;
    case "gte":
      return price >= rule.conditions.value;
  }
}

export type PredictionStatus = "Hit" | "Missed" | "Open" | "Invalid";

export function predictionStatus(
  prediction: Prediction,
  price: number | null,
  now = Date.now() / 1_000,
  points: HistoryPoint[] = [],
): PredictionStatus {
  if (predictionTargetInvalid(prediction)) {
    return "Invalid";
  }
  const entryTime = predictionEntryTime(prediction);
  const expiresAt =
    (entryTime ?? Date.parse(prediction.createdAt) / 1_000) +
    prediction.horizonHours * 3_600;
  if (points.length > 0 && entryTime !== null) {
    if (findPredictionHit(prediction, points, entryTime, expiresAt, now)) {
      return "Hit";
    }
  } else if (
    price !== null &&
    (prediction.direction === "up"
      ? price >= prediction.targetPrice
      : price <= prediction.targetPrice)
  ) {
    return "Hit";
  }
  return now >= expiresAt ? "Missed" : "Open";
}
