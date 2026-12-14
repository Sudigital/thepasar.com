export const SIGNAL_IDS = [
  "ema_cross",
  "triple_ema",
  "macd_hist",
  "rsi_reversion",
  "stoch_rsi",
  "bb_breakout",
  "bb_bounce",
  "vwap_reclaim",
  "mfi_flow",
  "psar_flip",
] as const;

export const FILTER_IDS = [
  "min_liquidity",
  "pool_age",
  "adx_trend",
  "volume_spike",
  "buy_pressure",
  "atr_stop",
] as const;

export const MAX_STRATEGY_TOKENS = 6;
export const MIN_RESERVE_USD = 50_000;
export const MIN_POOL_AGE_HOURS = 24;
export const MIN_ADX = 25;
export const MIN_BUY_RATIO = 0.55;
export const VOLUME_SPIKE_MULTIPLE = 1.5;
export const ATR_STOP_MULTIPLE = 2;

export type SignalId = (typeof SIGNAL_IDS)[number];
export type FilterId = (typeof FILTER_IDS)[number];

export interface StrategyConfig {
  name: string;
  signals: SignalId[];
  combineMode: "AND" | "OR";
  filters: FilterId[];
  minReserveUsd?: number;
}

export const SIGNAL_LABELS: Record<SignalId, string> = {
  ema_cross: "EMA 12/26 cross",
  triple_ema: "Triple EMA ribbon",
  macd_hist: "MACD histogram",
  rsi_reversion: "RSI reversion",
  stoch_rsi: "Stoch RSI cross",
  bb_breakout: "Bollinger breakout",
  bb_bounce: "Bollinger bounce",
  vwap_reclaim: "VWAP reclaim",
  mfi_flow: "MFI flow",
  psar_flip: "Parabolic SAR flip",
};

export const FILTER_LABELS: Record<FilterId, string> = {
  min_liquidity: "Min liquidity",
  pool_age: "Pool age",
  adx_trend: "ADX trend",
  volume_spike: "Volume spike",
  buy_pressure: "Buy pressure",
  atr_stop: "ATR trailing stop",
};

export const SIGNAL_HINTS: Record<SignalId, string> = {
  ema_cross: "Buy when EMA(12) > EMA(26); sell when it flips below.",
  triple_ema: "Buy when EMA(8) > EMA(21) > EMA(55); sell when EMA(8) < EMA(21).",
  macd_hist: "Buy when the MACD histogram is positive; sell when negative.",
  rsi_reversion: "Buy RSI(14) < 30; sell RSI(14) > 70.",
  stoch_rsi: "Buy a %K/%D cross under 20; sell a cross above 80.",
  bb_breakout: "Buy a close above the upper Bollinger band; sell below the middle.",
  bb_bounce: "Buy a reclaim of the lower band; sell at the upper band.",
  vwap_reclaim: "Buy above cumulative VWAP; sell below it.",
  mfi_flow: "Buy MFI(14) < 25; sell MFI(14) > 80.",
  psar_flip: "Buy when Parabolic SAR is below the low; sell when above the high.",
};

export const FILTER_HINTS: Record<FilterId, string> = {
  min_liquidity: "Pool reserve must clear the minimum (default $50,000).",
  pool_age: "Pool must be at least 24 hours old.",
  adx_trend: "ADX(14) must be above 25.",
  volume_spike: "Candle volume must exceed 1.5x the 20-candle average.",
  buy_pressure: "24h buys must be at least 55% of trades.",
  atr_stop: "Exit when the close drops 2 ATR below the trailing peak.",
};

export const PRESETS: StrategyConfig[] = [
  {
    name: "Parabolic Memecoin Rider",
    signals: ["triple_ema", "psar_flip"],
    combineMode: "AND",
    filters: ["min_liquidity", "pool_age", "atr_stop"],
    minReserveUsd: MIN_RESERVE_USD,
  },
  {
    name: "Intraday DEX Scalper",
    signals: ["vwap_reclaim", "stoch_rsi"],
    combineMode: "AND",
    filters: ["volume_spike", "buy_pressure"],
  },
  {
    name: "Volatility Squeeze Hunter",
    signals: ["bb_breakout", "macd_hist"],
    combineMode: "AND",
    filters: ["adx_trend", "volume_spike"],
  },
  {
    name: "Smart-Money Dip Buyer",
    signals: ["rsi_reversion", "mfi_flow"],
    combineMode: "AND",
    filters: ["min_liquidity", "buy_pressure"],
    minReserveUsd: MIN_RESERVE_USD,
  },
  {
    name: "Tokenized Stock Mean Reverter",
    signals: ["bb_bounce", "rsi_reversion"],
    combineMode: "OR",
    filters: ["atr_stop"],
  },
];

export function parseStrategyJson(text: string): {
  config: StrategyConfig | null;
  errors: string[];
} {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return {
      config: null,
      errors: [error instanceof Error ? error.message : "Invalid JSON"],
    };
  }
  if (!value || typeof value !== "object") {
    return { config: null, errors: ["Strategy must be a JSON object."] };
  }
  const raw = value as Record<string, unknown>;
  const errors: string[] = [];
  if (typeof raw.name !== "string" || raw.name.trim() === "") {
    errors.push("name must be a non-empty string.");
  }
  const signals = Array.isArray(raw.signals)
    ? raw.signals.filter((item): item is SignalId =>
        SIGNAL_IDS.includes(item as SignalId),
      )
    : [];
  if (signals.length === 0) {
    errors.push(`signals must include one of: ${SIGNAL_IDS.join(", ")}.`);
  }
  const filters = Array.isArray(raw.filters)
    ? raw.filters.filter((item): item is FilterId =>
        FILTER_IDS.includes(item as FilterId),
      )
    : [];
  if (raw.combineMode !== "AND" && raw.combineMode !== "OR") {
    errors.push('combineMode must be "AND" or "OR".');
  }
  if (
    raw.minReserveUsd !== undefined &&
    (typeof raw.minReserveUsd !== "number" || raw.minReserveUsd < 0)
  ) {
    errors.push("minReserveUsd must be a non-negative number.");
  }
  if (errors.length > 0) {
    return { config: null, errors };
  }
  return {
    config: {
      name: (raw.name as string).trim(),
      signals,
      filters,
      combineMode: raw.combineMode as "AND" | "OR",
      ...(typeof raw.minReserveUsd === "number"
        ? { minReserveUsd: raw.minReserveUsd }
        : {}),
    },
    errors: [],
  };
}
