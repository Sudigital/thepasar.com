import type {
  ChartBriefForecast,
  ChartBriefPrediction,
  ChartBriefStrategy,
  ChartBriefToken,
  TokenSignal,
} from "@/lib/types";

export const SIGNAL_MODES = ["conservative", "balanced", "aggressive"] as const;
export type SignalMode = (typeof SIGNAL_MODES)[number];

export const SIGNAL_MODE_LABELS: Record<SignalMode, string> = {
  conservative: "Conservative",
  balanced: "Balanced",
  aggressive: "Aggressive",
};

const THRESHOLDS: Record<
  SignalMode,
  { buy: number; watch: number; drivers: number }
> = {
  conservative: { buy: 70, watch: 45, drivers: 2 },
  balanced: { buy: 60, watch: 40, drivers: 2 },
  aggressive: { buy: 50, watch: 35, drivers: 1 },
};

const HYSTERESIS_MARGIN = 5;

function stabilizeAction(
  rawAction: TokenSignal["action"],
  previousAction: TokenSignal["action"] | null | undefined,
  score: number,
  threshold: { buy: number; watch: number; drivers: number },
  bearishDrivers: number,
): TokenSignal["action"] {
  if (!previousAction || previousAction === rawAction) {
    return rawAction;
  }
  if (previousAction === "Buy") {
    if (rawAction === "Watch") {
      return "Watch";
    }
    if (rawAction === "Avoid") {
      return bearishDrivers >= 2 && score <= threshold.watch - HYSTERESIS_MARGIN
        ? "Avoid"
        : "Watch";
    }
  }
  if (previousAction === "Watch") {
    if (rawAction === "Avoid") {
      return score < threshold.watch - HYSTERESIS_MARGIN ? "Avoid" : "Watch";
    }
    return rawAction;
  }
  return rawAction;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatPct(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function scoreTokenSignal({
  changePct,
  strategy,
  prediction,
  forecast,
  mode = "conservative",
  previousAction = null,
}: {
  changePct: number;
  strategy: ChartBriefStrategy | null;
  prediction: ChartBriefPrediction | null;
  forecast: ChartBriefForecast | null;
  mode?: SignalMode;
  previousAction?: TokenSignal["action"] | null;
}): TokenSignal {
  const threshold = THRESHOLDS[mode];
  let score = 50;
  const bullish: string[] = [];
  const bearish: string[] = [];
  const reasons: string[] = [];

  if (strategy && (strategy.totalTrades ?? 0) > 0) {
    const net = strategy.netReturnPct ?? 0;
    const win = strategy.winRatePct ?? 50;
    const strategyScore =
      50 + clamp(net * 2, -25, 25) + clamp((win - 50) * 0.4, -10, 10);
    score += (strategyScore - 50) * 0.35;
    reasons.push(
      `Strategy ${formatPct(net)} net · ${win.toFixed(0)}% win · ${strategy.totalTrades} trades`,
    );
    if (net > 0 && win >= 50) bullish.push("strategy");
    if (net < 0 && win < 50) bearish.push("strategy");
  } else if (strategy) {
    score += 2;
    reasons.push(`Strategy ${strategy.name} selected`);
  } else {
    reasons.push("No saved backtest");
  }

  if (forecast) {
    const expected = forecast.expectedMovePct;
    const edge = forecast.upPct - forecast.downPct;
    let forecastScore = 50 + clamp(expected * 8, -20, 20);
    forecastScore += clamp(edge * 0.3, -10, 10);
    if (forecast.regime === "TRENDING_UP") forecastScore += 5;
    if (forecast.regime === "TRENDING_DOWN") forecastScore -= 5;
    score += (clamp(forecastScore, 0, 100) - 50) * 0.3;
    reasons.push(
      `Forecast ${formatPct(expected)} · up ${forecast.upPct.toFixed(0)}% vs down ${forecast.downPct.toFixed(0)}%`,
    );
    if (expected > 0 && forecast.upPct > forecast.downPct) {
      bullish.push("forecast");
    }
    if (expected < 0 && forecast.downPct > forecast.upPct) {
      bearish.push("forecast");
    }
  } else {
    reasons.push("No forecast window");
  }

  const jev = prediction?.jevNoul;
  if (typeof jev === "number") {
    score += clamp((jev - 0.5) * 40, -20, 20) * 0.2;
    reasons.push(`JEV ${Math.round(jev * 100)}%`);
    if (jev >= 0.6) bullish.push("jev");
    if (jev <= 0.4) bearish.push("jev");
  }

  if (prediction) {
    if (prediction.status === "Hit") {
      score += 4;
      bullish.push("prediction");
      reasons.push("Prediction hit");
    } else if (prediction.status === "Missed") {
      score -= 6;
      bearish.push("prediction");
      reasons.push("Prediction missed");
    } else if (prediction.status === "Invalid") {
      score -= 2;
      reasons.push("Prediction invalid");
    } else if (prediction.status === "Open") {
      if (prediction.direction === "up") {
        score += 3;
        bullish.push("prediction");
      } else {
        score -= 3;
        bearish.push("prediction");
      }
      reasons.push(`Prediction open ${prediction.direction}`);
    }
  }

  score += clamp(changePct * 5, -20, 20) * 0.15;
  if (Math.abs(changePct) >= 0.5) {
    reasons.push(`Momentum ${formatPct(changePct)}`);
    if (changePct > 0) bullish.push("momentum");
    if (changePct < 0) bearish.push("momentum");
  }

  score = Math.round(clamp(score, 0, 100));
  let action: TokenSignal["action"] = "Watch";
  if (
    score >= threshold.buy &&
    bullish.length >= threshold.drivers &&
    bearish.length === 0
  ) {
    action = "Buy";
  } else if (score < threshold.watch || bearish.length >= 2) {
    action = "Avoid";
  }
  action = stabilizeAction(
    action,
    previousAction,
    score,
    threshold,
    bearish.length,
  );
  const conviction =
    (action === "Buy" && bullish.length >= 2) ||
    (action === "Avoid" && bearish.length >= 2)
      ? "high"
      : action === "Watch" && Math.abs(score - 50) < 10
        ? "low"
        : "medium";
  return {
    score,
    action,
    conviction,
    reasons: reasons.slice(0, 4),
    bullishDrivers: bullish.length,
    bearishDrivers: bearish.length,
  };
}

export function signalFromChartToken(
  token: ChartBriefToken,
  mode: SignalMode = "conservative",
  previousAction: TokenSignal["action"] | null = null,
): TokenSignal {
  return scoreTokenSignal({
    changePct: token.changePct,
    strategy: token.strategy,
    prediction: token.prediction,
    forecast: token.forecast,
    mode,
    previousAction,
  });
}

export type SignalResolver = (
  token: ChartBriefToken,
  mode?: SignalMode,
) => TokenSignal;

type ResolverEntry = {
  snapshot: string;
  signal: TokenSignal;
};

function signalSnapshot(token: ChartBriefToken, mode: SignalMode): string {
  return JSON.stringify([
    mode,
    token.address,
    token.changePct,
    token.strategy
      ? [
          token.strategy.name,
          token.strategy.signals,
          token.strategy.filters,
          token.strategy.combineMode,
          token.strategy.netReturnPct ?? null,
          token.strategy.winRatePct ?? null,
          token.strategy.totalTrades ?? null,
        ]
      : null,
    token.prediction
      ? [
          token.prediction.direction,
          token.prediction.targetPrice,
          token.prediction.horizonHours,
          token.prediction.status,
          token.prediction.jevNoul ?? null,
        ]
      : null,
    token.forecast
      ? [
          token.forecast.model,
          token.forecast.horizon,
          token.forecast.expectedMovePct,
          token.forecast.regime,
          token.forecast.upPct,
          token.forecast.flatPct,
          token.forecast.downPct,
        ]
      : null,
  ]);
}

export function createSignalResolver(): SignalResolver {
  const entries = new Map<string, ResolverEntry>();
  return (token, mode = "conservative") => {
    const key = `${mode}:${token.address}`;
    const snapshot = signalSnapshot(token, mode);
    const current = entries.get(key);
    if (current?.snapshot === snapshot) {
      return current.signal;
    }
    const signal = signalFromChartToken(
      token,
      mode,
      current?.signal.action ?? null,
    );
    entries.set(key, { snapshot, signal });
    return signal;
  };
}
