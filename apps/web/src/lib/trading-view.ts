import type {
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
): PredictionStatus {
  const entryPrice = prediction.entryPrice;
  if (
    typeof entryPrice === "number" &&
    Number.isFinite(entryPrice) &&
    entryPrice > 0
  ) {
    const wrongSide =
      prediction.direction === "up"
        ? prediction.targetPrice <= entryPrice
        : prediction.targetPrice >= entryPrice;
    if (wrongSide) {
      return "Invalid";
    }
  }
  if (
    price !== null &&
    (prediction.direction === "up"
      ? price >= prediction.targetPrice
      : price <= prediction.targetPrice)
  ) {
    return "Hit";
  }
  const expiresAt =
    Date.parse(prediction.createdAt) / 1_000 + prediction.horizonHours * 3_600;
  return now >= expiresAt ? "Missed" : "Open";
}
