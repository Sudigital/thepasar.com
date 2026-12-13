export const SIGNAL_IDS = [
  "ema_cross",
  "macd_hist",
  "rsi_reversion",
  "bb_breakout",
  "vwap_reclaim",
] as const;

export const FILTER_IDS = [
  "min_liquidity",
  "volume_spike",
  "buy_pressure",
  "atr_stop",
] as const;

export const MAX_STRATEGY_TOKENS = 6;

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
  ema_cross: "EMA 9/21 cross",
  macd_hist: "MACD histogram",
  rsi_reversion: "RSI reversion",
  bb_breakout: "Bollinger breakout",
  vwap_reclaim: "VWAP reclaim",
};

export const FILTER_LABELS: Record<FilterId, string> = {
  min_liquidity: "Min liquidity",
  volume_spike: "Volume spike",
  buy_pressure: "Buy pressure",
  atr_stop: "ATR stop",
};

export const PRESETS: StrategyConfig[] = [
  {
    name: "Memecoin Momentum Sniper",
    signals: ["ema_cross", "vwap_reclaim"],
    combineMode: "AND",
    filters: ["min_liquidity", "volume_spike", "atr_stop"],
    minReserveUsd: 50_000,
  },
  {
    name: "Dip Buyer / Mean Reversion",
    signals: ["rsi_reversion", "bb_breakout"],
    combineMode: "OR",
    filters: ["min_liquidity", "buy_pressure"],
    minReserveUsd: 50_000,
  },
  {
    name: "Trend + Momentum Confirmation",
    signals: ["ema_cross", "macd_hist"],
    combineMode: "AND",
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
