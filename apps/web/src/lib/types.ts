export type SafetyVerdict = "looks_ok" | "caution" | "avoid" | "unknown";

export interface TokenEvidence {
  address: string;
  name?: string | null;
  symbol?: string | null;
  image_url?: string | null;
  price_usd?: number | null;
  change_24h?: number | null;
  liquidity_usd?: number | null;
  pool_age_days?: number | null;
  volume_24h?: number | null;
  gt_score?: number | null;
  is_honeypot?: string | null;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  security_checked: boolean;
  holders?: number | null;
  top10_holder_pct?: number | null;
  buys_24h?: number | null;
  sells_24h?: number | null;
  observed_at: number;
}

export interface ScanResult {
  verdict: SafetyVerdict;
  reasons: string[];
  evidence: TokenEvidence;
  evidence_hash: string;
  computed_by: string;
  data_by: string;
}

export type RuleMetric = "price" | "change_24h" | "liquidity_usd" | "top10_holder_pct";
export type RuleOperator = "lt" | "gt" | "lte" | "gte";

export interface RuleCondition {
  metric: RuleMetric;
  operator: RuleOperator;
  value: number;
}

export interface WatchAddress {
  id: string;
  address: string;
  label: string | null;
  createdAt: string;
}

export interface JevChoiceAnswer {
  type: "choice";
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface JevNoulAnswer {
  type: "noul";
  noul: number;
}

export type JevAnswer = JevChoiceAnswer | JevNoulAnswer;

export interface JevDecision {
  kind: "strategy" | "prediction";
  model: string;
  answer: JevAnswer;
  analyzedAt: number;
}

export interface WatchRule {
  id: string;
  address: string;
  conditions: RuleCondition;
  intervalSecs: number;
  telegramEnabled: boolean;
  active: boolean;
  monitorId: string;
  jev?: JevDecision | null;
  createdAt: string;
}

export interface SignalSnapshot {
  price?: number | null;
  change_24h?: number | null;
  liquidity_usd?: number | null;
  top10_holder_pct?: number | null;
  pool_age_days?: number | null;
  [key: string]: unknown;
}

export interface Signal {
  id: string;
  ruleId: string | null;
  address: string;
  snapshot: SignalSnapshot;
  verdict: string;
  reasons: string[];
  rationale: string | null;
  createdAt: string;
}

export interface TelegramLink {
  url: string;
  code: string;
}

export type PredictionDirection = "up" | "down";

export interface Prediction {
  id: string;
  address: string;
  direction: PredictionDirection;
  targetPrice: number;
  horizonHours: number;
  note: string | null;
  jev?: JevDecision | null;
  createdAt: string;
}

export interface RecommendedToken {
  address: string;
  symbol: string;
  name: string;
  image?: string | null;
  priceUsd?: number | null;
  change24h?: number | null;
  marketCap?: number | null;
  sources: string[];
  reason: string;
}

export interface StrategyDecisionInput {
  kind: "strategy";
  address: string;
  conditions: RuleCondition;
  intervalSecs: number;
}

export interface PredictionDecisionInput {
  kind: "prediction";
  address: string;
  direction: PredictionDirection;
  targetPrice: number;
  horizonHours: number;
}

export interface RecommendationSources {
  ai: boolean;
  coingecko: boolean;
}

export interface Recommendations {
  items: RecommendedToken[];
  sources: RecommendationSources;
  generatedAt: number;
}

export interface TokenMeta {
  symbol?: string | null;
  name?: string | null;
  image?: string | null;
}

export interface HistoryPoint {
  time: number;
  close: number;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  volume?: number | null;
}

export interface HistorySeries {
  address: string;
  pool: string;
  points: HistoryPoint[];
  reserve_usd?: number | null;
  name?: string | null;
  symbol?: string | null;
  image?: string | null;
}

export interface HistoryErrorEntry {
  address: string;
  error: string;
}

export interface HistoryResponse {
  series: HistorySeries[];
  errors: HistoryErrorEntry[];
}
