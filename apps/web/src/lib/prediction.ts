import { ATR, EMA } from "technicalindicators";

import { closedCandlePoints } from "@/lib/backtest";
import type { HistoryPoint } from "@/lib/types";

export const FORECAST_MODEL_IDS = [
  "monte_carlo_gbm",
  "atr_volatility_cone",
  "markov_regime",
  "mean_reversion_ou",
] as const;

export const FORECAST_HORIZONS = [6, 12, 24] as const;

export type ForecastModelId = (typeof FORECAST_MODEL_IDS)[number];
export type ForecastHorizon = (typeof FORECAST_HORIZONS)[number];

export const FORECAST_MODEL_LABELS: Record<ForecastModelId, string> = {
  monte_carlo_gbm: "Monte Carlo GBM",
  atr_volatility_cone: "ATR volatility cone",
  markov_regime: "Markov regime",
  mean_reversion_ou: "OU mean reversion",
};

export const FORECAST_MODEL_HINTS: Record<ForecastModelId, string> = {
  monte_carlo_gbm:
    "500 seeded geometric-Brownian-motion paths from the last 100 log returns.",
  atr_volatility_cone:
    "Projects the EMA(12) slope and widens it by 1.5 ATR(14) per square-root step.",
  markov_regime:
    "Three return states (up, flat, down) and a smoothed transition matrix.",
  mean_reversion_ou:
    "AR(1)-estimated pull back to the 20-candle mean with an OU variance band.",
};

export type ForecastRegime = "TRENDING_UP" | "TRENDING_DOWN" | "RANGING";

export interface ForecastPoint {
  time: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface ForecastProbabilities {
  upPct: number;
  flatPct: number;
  downPct: number;
}

export interface ForecastResult {
  model: ForecastModelId;
  cone: ForecastPoint[];
  expectedMovePct: number;
  regime: ForecastRegime;
  nextCandleProb: ForecastProbabilities;
  note: string | null;
}

export interface ForecastOptions {
  address: string;
  points: HistoryPoint[];
  model: ForecastModelId;
  horizon: number;
  intervalSecs: number;
  anchorPrice?: number | null;
  anchorTime?: number | null;
}

const SIMULATIONS = 500;
const MIN_CANDLES = 30;
const RETURN_WINDOW = 100;

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function hashSeed(text: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values: number[], average: number): number {
  const variance =
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) /
    Math.max(1, values.length - 1);
  return Math.sqrt(variance);
}

function normal(random: () => number): number {
  const u1 = random() || 1e-9;
  const u2 = random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function quantile(sorted: number[], fraction: number): number {
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(sorted.length * fraction)),
  );
  return sorted[index];
}

function regimeOf(lastPrice: number, firstPrice: number, stdDev: number) {
  const netChange = firstPrice > 0 ? (lastPrice - firstPrice) / firstPrice : 0;
  if (netChange > stdDev * 3) {
    return "TRENDING_UP" as const;
  }
  if (netChange < -stdDev * 3) {
    return "TRENDING_DOWN" as const;
  }
  return "RANGING" as const;
}

function stateOf(value: number, threshold: number): 0 | 1 | 2 {
  if (value > threshold) {
    return 0;
  }
  if (value < -threshold) {
    return 2;
  }
  return 1;
}

function markovOdds(
  returns: number[],
  stdDev: number,
): ForecastProbabilities & { expectedLogReturn: number } {
  const threshold = Math.max(stdDev * 0.5, 1e-9);
  const counts = [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ];
  const sums = [0, 0, 0];
  const sizes = [0, 0, 0];
  for (let index = 1; index < returns.length; index += 1) {
    const previous = stateOf(returns[index - 1], threshold);
    const current = stateOf(returns[index], threshold);
    counts[previous][current] += 1;
    sums[current] += returns[index];
    sizes[current] += 1;
  }
  const currentState = stateOf(returns[returns.length - 1] ?? 0, threshold);
  const row = counts[currentState];
  const total = row.reduce((sum, value) => sum + value, 0);
  const probabilities = {
    upPct: Number(((row[0] / total) * 100).toFixed(1)),
    flatPct: Number(((row[1] / total) * 100).toFixed(1)),
    downPct: Number(((row[2] / total) * 100).toFixed(1)),
  };
  const stateMeans = sums.map((sum, index) =>
    sizes[index] > 0 ? sum / sizes[index] : 0,
  );
  return {
    ...probabilities,
    expectedLogReturn:
      (probabilities.upPct / 100) * stateMeans[0] +
      (probabilities.flatPct / 100) * stateMeans[1] +
      (probabilities.downPct / 100) * stateMeans[2],
  };
}

function atrCone(
  closes: number[],
  lastPrice: number,
  lastTime: number,
  horizon: number,
  intervalSecs: number,
  atrLast: number,
): ForecastPoint[] {
  const ema = EMA.calculate({ period: 12, values: closes });
  const emaLast = ema.at(-1) ?? lastPrice;
  const emaPrevious = ema.at(-6) ?? emaLast;
  const slope = (emaLast - emaPrevious) / 5;
  return Array.from({ length: horizon }, (_, index) => {
    const step = index + 1;
    const p50 = Math.max(lastPrice + slope * step, lastPrice * 0.01);
    const band = Math.max(atrLast, 1e-9) * 1.5 * Math.sqrt(step);
    return {
      time: lastTime + step * intervalSecs,
      p10: Math.max(p50 - band, lastPrice * 0.001),
      p50,
      p90: p50 + band,
    };
  });
}

function markovCone(
  lastPrice: number,
  lastTime: number,
  horizon: number,
  intervalSecs: number,
  stdDev: number,
  expectedLogReturn: number,
): ForecastPoint[] {
  return Array.from({ length: horizon }, (_, index) => {
    const step = index + 1;
    const p50 = lastPrice * Math.exp(expectedLogReturn * step);
    const band = Math.max(stdDev, 1e-9) * Math.sqrt(step) * 1.2816;
    return {
      time: lastTime + step * intervalSecs,
      p10: lastPrice * Math.exp(expectedLogReturn * step - band),
      p50,
      p90: lastPrice * Math.exp(expectedLogReturn * step + band),
    };
  });
}

function ouCone(
  closes: number[],
  lastPrice: number,
  lastTime: number,
  horizon: number,
  intervalSecs: number,
): ForecastPoint[] {
  const window = closes.slice(-50);
  const meanPrice = mean(closes.slice(-20));
  let covariance = 0;
  let variance = 0;
  for (let index = 1; index < window.length; index += 1) {
    const previous = window[index - 1] - meanPrice;
    const current = window[index] - meanPrice;
    covariance += previous * current;
    variance += previous * previous;
  }
  const phi = variance > 0 ? covariance / variance : 0;
  const theta = Math.min(0.9, Math.max(0.02, phi > 0 && phi < 1 ? -Math.log(phi) : 0.1));
  const residualStd = standardDeviation(
    window.map((value) => value - meanPrice),
    mean(window.map((value) => value - meanPrice)),
  );
  const cone = Array.from({ length: horizon }, (_, index) => {
    const step = index + 1;
    const pull = Math.exp(-theta * step);
    const p50 = meanPrice + (lastPrice - meanPrice) * pull;
    const varianceFactor = Math.sqrt((1 - Math.exp(-2 * theta * step)) / (2 * theta));
    const band = Math.max(residualStd, 1e-9) * varianceFactor * 1.2816;
    return {
      time: lastTime + step * intervalSecs,
      p10: Math.max(p50 - band, meanPrice * 0.001),
      p50,
      p90: p50 + band,
    };
  });
  return cone;
}

export function runForecast(options: ForecastOptions): ForecastResult {
  const intervalSecs = options.intervalSecs > 0 ? options.intervalSecs : 3_600;
  const horizon = Math.min(48, Math.max(1, Math.round(options.horizon)));
  const points = closedCandlePoints(
    options.points,
    Date.now() / 1_000,
    intervalSecs,
  ).filter((point) => Number.isFinite(point.close) && point.close > 0);
  const empty: ForecastResult = {
    model: options.model,
    cone: [],
    expectedMovePct: 0,
    regime: "RANGING",
    nextCandleProb: { upPct: 0, flatPct: 0, downPct: 0 },
    note: null,
  };
  if (points.length < MIN_CANDLES) {
    return {
      ...empty,
      note: `Forecast needs at least ${MIN_CANDLES} closed candles; this token has ${points.length}.`,
    };
  }

  const closes = points.map((point) => point.close);
  const window = closes.slice(-RETURN_WINDOW);
  const lastPrice =
    options.anchorPrice !== undefined &&
    options.anchorPrice !== null &&
    Number.isFinite(options.anchorPrice) &&
    options.anchorPrice > 0
      ? options.anchorPrice
      : closes[closes.length - 1];
  const lastTime =
    options.anchorTime !== undefined &&
    options.anchorTime !== null &&
    Number.isFinite(options.anchorTime) &&
    options.anchorTime > 0
      ? Math.round(options.anchorTime)
      : points[points.length - 1].time;
  const logReturns: number[] = [];
  for (let index = 1; index < window.length; index += 1) {
    if (window[index - 1] > 0) {
      logReturns.push(Math.log(window[index] / window[index - 1]));
    }
  }
  const averageReturn = mean(logReturns);
  const variance =
    logReturns.reduce(
      (sum, value) => sum + (value - averageReturn) ** 2,
      0,
    ) / Math.max(1, logReturns.length - 1);
  const stdDev = Math.sqrt(variance);
  const markov = markovOdds(logReturns, stdDev);
  const regime = regimeOf(lastPrice, window[0], stdDev);
  const notes: string[] = [];
  if (points.length < 60) {
    notes.push(`Only ${points.length} closed candles; 60+ gives warmer indicators.`);
  }
  if (stdDev === 0) {
    notes.push("Flat return window: every projected path stays at the last price.");
  }

  let cone: ForecastPoint[];
  if (options.model === "atr_volatility_cone") {
    const atr = ATR.calculate({
      period: 14,
      high: points.map((point) => point.high ?? point.close),
      low: points.map((point) => point.low ?? point.close),
      close: closes,
    });
    if (atr.length === 0) {
      notes.push("ATR was unavailable; the cone used return volatility instead.");
    }
    cone = atrCone(
      closes,
      lastPrice,
      lastTime,
      horizon,
      intervalSecs,
      Math.max(atr.at(-1) ?? stdDev * lastPrice, 1e-9),
    );
  } else if (options.model === "markov_regime") {
    cone = markovCone(
      lastPrice,
      lastTime,
      horizon,
      intervalSecs,
      stdDev,
      markov.expectedLogReturn,
    );
  } else if (options.model === "mean_reversion_ou") {
    cone = ouCone(closes, lastPrice, lastTime, horizon, intervalSecs);
  } else {
    const seedTime = points[points.length - 1].time;
    const random = seededRandom(
      hashSeed(
        `${options.address}:${seedTime}:${options.model}:${horizon}:${intervalSecs}`,
      ),
    );
    const paths: number[][] = Array.from({ length: horizon }, () => []);
    for (let simulation = 0; simulation < SIMULATIONS; simulation += 1) {
      let price = lastPrice;
      for (let step = 0; step < horizon; step += 1) {
        const drift = averageReturn * 0.5 - 0.5 * variance;
        price *= Math.exp(drift + stdDev * normal(random));
        paths[step].push(price);
      }
    }
    cone = paths.map((prices, index) => {
      prices.sort((left, right) => left - right);
      return {
        time: lastTime + (index + 1) * intervalSecs,
        p10: quantile(prices, 0.1),
        p50: quantile(prices, 0.5),
        p90: quantile(prices, 0.9),
      };
    });
  }

  const finalMedian = cone[cone.length - 1].p50;
  return {
    model: options.model,
    cone,
    expectedMovePct: Number((((finalMedian - lastPrice) / lastPrice) * 100).toFixed(2)),
    regime,
    nextCandleProb: {
      upPct: markov.upPct,
      flatPct: markov.flatPct,
      downPct: markov.downPct,
    },
    note: notes.length > 0 ? notes.join(" ") : null,
  };
}
