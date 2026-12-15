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
  developer_holding_pct?: number | null;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  security_checked: boolean;
  holders?: number | null;
  top10_holder_pct?: number | null;
  buys_24h?: number | null;
  sells_24h?: number | null;
  observed_at: number;
}

export type MarginBand = "ok" | "caution" | "avoid" | "unknown";

export interface SafetyThresholds {
  liquidity_avoid_usd: number;
  liquidity_caution_usd: number;
  top10_caution_pct: number;
  top10_avoid_pct: number;
  gt_score_avoid: number;
  gt_score_caution: number;
  developer_holding_caution_pct: number;
  developer_holding_avoid_pct: number;
  pool_age_caution_days: number;
  sell_pressure_caution_pct: number;
}

export interface MarginBoundary {
  threshold: number;
  next_verdict: SafetyVerdict;
  distance: number;
  summary: string;
}

export interface SafetyMargin {
  metric: string;
  label: string;
  value: number | null;
  unit: string;
  band: MarginBand;
  improving: MarginBoundary | null;
  worsening: MarginBoundary | null;
  summary: string;
  required_action?: string | null;
}

export interface ScanResult {
  verdict: SafetyVerdict;
  reasons: string[];
  passed?: string[];
  evidence: TokenEvidence;
  evidence_hash: string;
  computed_by: string;
  data_by: string;
  thresholds?: SafetyThresholds;
  margins?: SafetyMargin[];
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
  entryPrice?: number | null;
  entryAt?: string | null;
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
  pool_age_hours?: number | null;
  recent_buy_ratio?: number | null;
  name?: string | null;
  symbol?: string | null;
  image?: string | null;
  price_usd?: number | null;
  change_24h?: number | null;
}

export interface HistoryErrorEntry {
  address: string;
  error: string;
}

export interface HistoryResponse {
  series: HistorySeries[];
  errors: HistoryErrorEntry[];
}

export interface InsightReceipt {
  endpoint: string;
  fetched_at: number;
}

export interface TokenInsightToken {
  address: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  description: string | null;
  categories: string[];
  websites: string[];
  twitter: string | null;
  telegram: string | null;
  gt_verified: boolean;
  coingecko_coin_id: string | null;
  gt_score_details: Record<string, number>;
}

export interface TokenInsightMarket {
  price_usd: number | null;
  change_24h: number | null;
  market_cap: number | null;
  fdv: number | null;
  volume_24h: number | null;
  liquidity_usd: number | null;
  pool_age_days: number | null;
  buys_24h: number | null;
  sells_24h: number | null;
  high_24h: number | null;
  low_24h: number | null;
}

export interface InsightDistribution {
  top_10: number | null;
  next_10: number | null;
  next_20: number | null;
  rest: number | null;
}

export interface InsightHolder {
  rank: number | null;
  address: string;
  label: string | null;
  amount: number | null;
  percentage: number | null;
  value_usd: number | null;
}

export interface TokenInsightHolders {
  count: number | null;
  top_10_pct: number | null;
  distribution: InsightDistribution | null;
  top: InsightHolder[];
  updated_at: number | null;
}

export interface TokenInsightPoolWindow {
  volume_usd: number | null;
  price_change_pct: number | null;
  buys: number | null;
  sells: number | null;
  unique_traders: number | null;
}

export interface TokenInsightPool {
  address: string;
  name: string | null;
  dex: string | null;
  reserve_usd: number | null;
  price_usd: number | null;
  price_change_pct: number | null;
  volume_usd: number | null;
  buys: number | null;
  sells: number | null;
  unique_traders: number | null;
  pool_created_at: number | null;
  windows: Record<string, TokenInsightPoolWindow>;
}

export interface TokenInsightTrader {
  address: string;
  realized_pnl_usd: number | null;
  unrealized_pnl_usd: number | null;
  token_balance: number | null;
  average_buy_price_usd: number | null;
  average_sell_price_usd: number | null;
  total_buy_count: number | null;
  total_sell_count: number | null;
  total_buy_usd: number | null;
  total_sell_usd: number | null;
  explorer_url: string | null;
}

export interface TokenInsightTrade {
  tx_hash: string | null;
  timestamp: number;
  kind: string | null;
  volume_usd: number | null;
  price_usd: number | null;
  dex: string | null;
  pool_address: string | null;
  from_token_address: string | null;
  to_token_address: string | null;
  from_amount: number | null;
  to_amount: number | null;
  tx_from_address: string | null;
}

export interface TokenInsightNews {
  title: string;
  url: string;
  image: string | null;
  author: string | null;
  source: string | null;
  posted_at: number;
  related_coin_ids: string[];
}

export interface TokenInsightIssuer {
  id: string;
  name: string | null;
}

export interface TokenInsightRwaToken {
  id: string;
  symbol: string | null;
  name: string | null;
  issuer: TokenInsightIssuer | null;
  solana_address: string | null;
  platforms: Record<string, string>;
}

export interface TokenInsightRwaMarketData {
  price_usd: number | null;
  market_cap: number | null;
  volume_24h: number | null;
  change_24h: number | null;
  high_24h: number | null;
  low_24h: number | null;
}

export interface TokenInsightRwaMarket {
  market: string | null;
  market_logo: string | null;
  base: string | null;
  target: string | null;
  price_usd: number | null;
  volume_usd: number | null;
  trade_url: string | null;
  coin_id: string | null;
}

export interface TokenInsightRwa {
  id: string;
  name: string;
  symbol: string | null;
  asset_type: string | null;
  image: string | null;
  market: TokenInsightRwaMarketData | null;
  tokens: TokenInsightRwaToken[];
  markets: TokenInsightRwaMarket[];
  off_hours: TokenInsightOffHours | null;
}

export interface TokenInsightOffHoursMove {
  timestamp: number;
  change_pct: number;
  session: string;
}

export interface TokenInsightOffHours {
  open_hours: number;
  closed_hours: number;
  open_avg_abs_pct: number | null;
  closed_avg_abs_pct: number | null;
  open_max_abs_pct: number | null;
  closed_max_abs_pct: number | null;
  largest_closed: TokenInsightOffHoursMove[];
}

export interface TokenInsightGlobal {
  total_market_cap_usd: number | null;
  total_volume_usd: number | null;
  market_cap_change_percentage_24h_usd: number | null;
  btc_dominance: number | null;
  eth_dominance: number | null;
  active_cryptocurrencies: number | null;
}

export interface TokenInsightMover {
  id: string;
  name: string;
  symbol: string;
  image: string | null;
  price_usd: number | null;
  change_24h: number | null;
  market_cap: number | null;
}

export interface TokenInsightTrending {
  id: string;
  name: string;
  symbol: string;
  image: string | null;
  market_cap_rank: number | null;
  price_usd: number | null;
  change_24h: number | null;
}

export interface TokenInsightMarketContext {
  global: TokenInsightGlobal | null;
  gainers: TokenInsightMover[];
  losers: TokenInsightMover[];
  trending: TokenInsightTrending[];
}

export interface TokenInsight {
  address: string;
  timeframe: string;
  window: string;
  token: TokenInsightToken | null;
  market: TokenInsightMarket | null;
  safety: ScanResult | null;
  holders: TokenInsightHolders | null;
  pools: TokenInsightPool[];
  traders: TokenInsightTrader[];
  trades: TokenInsightTrade[];
  rwa: TokenInsightRwa | null;
  news: TokenInsightNews[];
  market_context: TokenInsightMarketContext | null;
  errors: Record<string, string>;
  receipts: Record<string, InsightReceipt>;
  fetched_at: number;
}

export type ChartBriefStance =
  | "buy"
  | "watch"
  | "review"
  | "reduce-risk"
  | "no-action";
export type ChartBriefActionKind = "add_rule" | "add_prediction" | "open_token";

export interface ChartBriefAction {
  kind: ChartBriefActionKind;
  label: string;
  address?: string | null;
}

export interface ChartBriefMessage {
  id: string;
  role: "assistant" | "system";
  stance: ChartBriefStance;
  tokenAddress?: string | null;
  title: string;
  body: string;
  actions: ChartBriefAction[];
}

export interface ExplorerToken {
  address: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  coingecko_coin_id: string | null;
  price_usd: number | null;
  change_24h: number | null;
  liquidity_usd: number | null;
  volume_24h: number | null;
  buys_24h: number | null;
  sells_24h: number | null;
}

export interface ExplorerPool {
  address: string;
  name: string | null;
  dex: string | null;
  base_address: string | null;
  base_symbol: string | null;
  quote_symbol: string | null;
  reserve_usd: number | null;
  volume_24h: number | null;
  change_24h: number | null;
  buys_24h: number | null;
  sells_24h: number | null;
  pool_created_at: number | null;
}

export interface ExplorerFeed {
  tokens: ExplorerToken[];
  pools: ExplorerPool[];
  receipt: InsightReceipt;
  fetched_at: number;
}

export interface ChartBrief {
  source: "ai" | "local";
  generatedAt: number;
  messages: ChartBriefMessage[];
}

export interface ChartBriefPrediction {
  direction: PredictionDirection;
  targetPrice: number;
  horizonHours: number;
  status: string;
  jevNoul?: number | null;
}

export interface ChartBriefStrategy {
  name: string;
  signals: string[];
  filters: string[];
  combineMode: "AND" | "OR";
  netReturnPct?: number | null;
  winRatePct?: number | null;
  totalTrades?: number | null;
}

export interface ChartBriefForecast {
  model: string;
  horizon: number;
  expectedMovePct: number;
  regime: string;
  upPct: number;
  flatPct: number;
  downPct: number;
}

export interface ChartBriefToken {
  address: string;
  symbol: string;
  name: string;
  priceLabel: string;
  changePct: number;
  strategy: ChartBriefStrategy | null;
  prediction: ChartBriefPrediction | null;
  forecast: ChartBriefForecast | null;
  signal: TokenSignal | null;
}

export interface ChartBriefInput {
  timeframe: string;
  tokens: ChartBriefToken[];
}

export type TokenSignalAction = "Buy" | "Watch" | "Avoid";
export type TokenSignalConviction = "high" | "medium" | "low";

export interface TokenSignal {
  score: number;
  action: TokenSignalAction;
  conviction: TokenSignalConviction;
  reasons: string[];
  bullishDrivers: number;
  bearishDrivers: number;
}
