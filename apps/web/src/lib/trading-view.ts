import {
  resolvePredictionOutcome,
  type PredictionStatus,
} from "@/lib/prediction-outcome";
import type {
  HistoryPoint,
  Prediction,
  RuleMetric,
  RuleOperator,
  WatchRule,
} from "@/lib/types";

export type { PredictionStatus } from "@/lib/prediction-outcome";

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

export function predictionStatus(
  prediction: Prediction,
  price: number | null,
  now = Date.now() / 1_000,
  points: HistoryPoint[] = [],
): PredictionStatus {
  return resolvePredictionOutcome(prediction, { price, now, points }).status;
}
