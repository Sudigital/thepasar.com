import {
  ATR,
  BollingerBands,
  EMA,
  MACD,
  RSI,
} from "technicalindicators";

import type { HistoryPoint } from "@/lib/types";
import type { StrategyConfig } from "@/lib/strategy";

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  returnPct: number;
  reason: "signal" | "stop" | "end";
}

export interface BacktestResult {
  address: string;
  netReturnPct: number;
  winRatePct: number;
  totalTrades: number;
  maxDrawdownPct: number;
  trades: BacktestTrade[];
  start: number | null;
  end: number | null;
  note: string | null;
}

const FEES_PCT = 0.2;
const WARMUP = 35;
const CANDLE_SECS = 3_600;

/**
 * Drop the last candle while its hourly bucket is still open. Both the browser
 * backtest and the live monitor evaluate closed candles only.
 */
export function closedCandlePoints(
  points: HistoryPoint[],
  now = Date.now() / 1_000,
): HistoryPoint[] {
  const last = points.at(-1);
  return last && last.time + CANDLE_SECS > now ? points.slice(0, -1) : points;
}

function align<T>(values: T[], length: number): Array<T | undefined> {
  const offset = length - values.length;
  return Array.from({ length }, (_, index) =>
    index >= offset && offset >= 0 ? values[index - offset] : undefined,
  );
}

function rollingAverage(values: number[], window: number): number[] {
  let sum = 0;
  return values.map((value, index) => {
    sum += value;
    if (index >= window) {
      sum -= values[index - window];
    }
    return sum / Math.min(index + 1, window);
  });
}

export function runBacktest(
  address: string,
  points: HistoryPoint[],
  config: StrategyConfig,
  reserveUsd: number | null = null,
): BacktestResult {
  const empty: BacktestResult = {
    address,
    netReturnPct: 0,
    winRatePct: 0,
    totalTrades: 0,
    maxDrawdownPct: 0,
    trades: [],
    start: null,
    end: null,
    note: null,
  };
  points = closedCandlePoints(points);
  if (points.length <= WARMUP) {
    return { ...empty, note: "Not enough candles for the indicators." };
  }

  const closes = points.map((item) => item.close);
  const opens = points.map((item) => item.open ?? item.close);
  const highs = points.map((item) => item.high ?? item.close);
  const lows = points.map((item) => item.low ?? item.close);
  const volumes = points.map((item) => item.volume ?? 0);

  const emaFast = align(EMA.calculate({ period: 9, values: closes }), points.length);
  const emaSlow = align(EMA.calculate({ period: 21, values: closes }), points.length);
  const macd = align(
    MACD.calculate({
      values: closes,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false,
    }),
    points.length,
  );
  const rsi = align(RSI.calculate({ period: 14, values: closes }), points.length);
  const bands = align(
    BollingerBands.calculate({ period: 20, stdDev: 2, values: closes }),
    points.length,
  );
  const atr = align(
    ATR.calculate({ period: 14, high: highs, low: lows, close: closes }),
    points.length,
  );
  const avgVolume = rollingAverage(volumes, 20);
  const vwap = (() => {
    let cumulativePv = 0;
    let cumulativeVolume = 0;
    return points.map((_item, index) => {
      const typical = (highs[index] + lows[index] + closes[index]) / 3;
      cumulativePv += typical * volumes[index];
      cumulativeVolume += volumes[index];
      return cumulativeVolume > 0 ? cumulativePv / cumulativeVolume : closes[index];
    });
  })();

  const has = (id: string) => config.signals.includes(id as never);
  const filterHas = (id: string) => config.filters.includes(id as never);

  const signalAt = (index: number): boolean => {
    const checks: boolean[] = [];
    if (has("ema_cross")) {
      checks.push(
        emaFast[index] !== undefined &&
          emaSlow[index] !== undefined &&
          emaFast[index]! > emaSlow[index]!,
      );
    }
    if (has("macd_hist")) {
      checks.push((macd[index]?.histogram ?? 0) > 0);
    }
    if (has("rsi_reversion")) {
      checks.push((rsi[index] ?? 100) < 30);
    }
    if (has("bb_breakout")) {
      checks.push(
        bands[index] !== undefined && closes[index] < bands[index]!.lower,
      );
    }
    if (has("vwap_reclaim")) {
      checks.push(closes[index] > vwap[index]);
    }
    if (checks.length === 0) {
      return false;
    }
    return config.combineMode === "AND"
      ? checks.every(Boolean)
      : checks.some(Boolean);
  };

  const filtersPass = (index: number): boolean => {
    if (filterHas("min_liquidity")) {
      if (
        reserveUsd !== null &&
        config.minReserveUsd !== undefined &&
        reserveUsd < config.minReserveUsd
      ) {
        return false;
      }
    }
    if (filterHas("volume_spike")) {
      if (volumes[index] <= avgVolume[index] * 1.5) {
        return false;
      }
    }
    if (filterHas("buy_pressure")) {
      if (!(closes[index] > opens[index] && volumes[index] >= avgVolume[index])) {
        return false;
      }
    }
    return true;
  };

  const trades: BacktestTrade[] = [];
  let equity = 1;
  let peak = 1;
  let maxDrawdown = 0;
  let position: {
    entryTime: number;
    entryPrice: number;
    stop: number | null;
  } | null = null;

  for (let index = WARMUP; index < points.length; index += 1) {
    const signal = signalAt(index);
    if (position) {
      const stopHit =
        position.stop !== null && (lows[index] ?? closes[index]) <= position.stop;
      if (stopHit || !signal) {
        const exitPrice = stopHit ? position.stop! : closes[index];
        const returnPct = (exitPrice / position.entryPrice - 1) * 100 - FEES_PCT;
        trades.push({
          entryTime: position.entryTime,
          exitTime: points[index].time,
          entryPrice: position.entryPrice,
          exitPrice,
          returnPct,
          reason: stopHit ? "stop" : "signal",
        });
        equity *= 1 + returnPct / 100;
        peak = Math.max(peak, equity);
        maxDrawdown = Math.max(maxDrawdown, ((peak - equity) / peak) * 100);
        position = null;
      }
    } else if (signal && filtersPass(index)) {
      const atrValue = atr[index];
      position = {
        entryTime: points[index].time,
        entryPrice: closes[index],
        stop:
          filterHas("atr_stop") && atrValue !== undefined
            ? closes[index] - atrValue * 2
            : null,
      };
    }
  }

  if (position) {
    const last = points[points.length - 1];
    const returnPct = (last.close / position.entryPrice - 1) * 100 - FEES_PCT;
    trades.push({
      entryTime: position.entryTime,
      exitTime: last.time,
      entryPrice: position.entryPrice,
      exitPrice: last.close,
      returnPct,
      reason: "end",
    });
    equity *= 1 + returnPct / 100;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, ((peak - equity) / peak) * 100);
  }

  const wins = trades.filter((trade) => trade.returnPct > 0).length;
  const minLiquiditySkipped =
    filterHas("min_liquidity") && reserveUsd === null;

  return {
    address,
    netReturnPct: (equity - 1) * 100,
    winRatePct: trades.length > 0 ? (wins / trades.length) * 100 : 0,
    totalTrades: trades.length,
    maxDrawdownPct: maxDrawdown,
    trades,
    start: points[WARMUP]?.time ?? null,
    end: points[points.length - 1]?.time ?? null,
    note: minLiquiditySkipped
      ? "Liquidity filter skipped: pool reserve was not available."
      : null,
  };
}
