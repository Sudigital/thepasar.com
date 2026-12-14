import {
  ADX,
  ATR,
  BollingerBands,
  EMA,
  MACD,
  MFI,
  PSAR,
  RSI,
  StochasticRSI,
  VWAP,
} from "technicalindicators";

import type { HistoryPoint } from "@/lib/types";
import {
  ATR_STOP_MULTIPLE,
  MIN_ADX,
  MIN_BUY_RATIO,
  MIN_POOL_AGE_HOURS,
  MIN_RESERVE_USD,
  VOLUME_SPIKE_MULTIPLE,
  type FilterId,
  type SignalId,
  type StrategyConfig,
} from "@/lib/strategy";

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  returnPct: number;
  rawReturnPct: number;
  reason: "signal" | "stop" | "end";
}

export interface BacktestResult {
  address: string;
  netReturnPct: number;
  rawReturnPct: number;
  winRatePct: number;
  totalTrades: number;
  maxDrawdownPct: number;
  averageSlippagePct: number;
  trades: BacktestTrade[];
  start: number | null;
  end: number | null;
  note: string | null;
}

export interface StrategyContext {
  reserveUsd?: number | null;
  poolAgeHours?: number | null;
  recentBuyRatio?: number | null;
}

const FEES_PCT = 0.2;
const WARMUP = 60;
const DEFAULT_INTERVAL_SECS = 3_600;
const MAX_SLIPPAGE = 0.15;

/**
 * Drop the last candle while its bucket is still open. Both the browser
 * backtest and the live monitor evaluate closed candles only.
 */
export function closedCandlePoints(
  points: HistoryPoint[],
  now = Date.now() / 1_000,
  intervalSecs = DEFAULT_INTERVAL_SECS,
): HistoryPoint[] {
  const last = points.at(-1);
  return last && last.time + intervalSecs > now ? points.slice(0, -1) : points;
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

function slippagePct(reserveUsd: number | null | undefined, equity: number) {
  if (!reserveUsd || reserveUsd <= 0) {
    return 0;
  }
  return Math.min((1_000 * Math.max(equity, 0)) / reserveUsd, MAX_SLIPPAGE);
}

export function runBacktest(
  address: string,
  points: HistoryPoint[],
  config: StrategyConfig,
  context: StrategyContext = {},
): BacktestResult {
  const empty: BacktestResult = {
    address,
    netReturnPct: 0,
    rawReturnPct: 0,
    winRatePct: 0,
    totalTrades: 0,
    maxDrawdownPct: 0,
    averageSlippagePct: 0,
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

  const ema8 = align(EMA.calculate({ period: 8, values: closes }), points.length);
  const ema12 = align(EMA.calculate({ period: 12, values: closes }), points.length);
  const ema21 = align(EMA.calculate({ period: 21, values: closes }), points.length);
  const ema26 = align(EMA.calculate({ period: 26, values: closes }), points.length);
  const ema55 = align(EMA.calculate({ period: 55, values: closes }), points.length);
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
  const stochRsi = align(
    StochasticRSI.calculate({
      values: closes,
      rsiPeriod: 14,
      stochasticPeriod: 14,
      kPeriod: 3,
      dPeriod: 3,
    }),
    points.length,
  );
  const bands = align(
    BollingerBands.calculate({ period: 20, stdDev: 2, values: closes }),
    points.length,
  );
  const atr = align(
    ATR.calculate({ period: 14, high: highs, low: lows, close: closes }),
    points.length,
  );
  const vwap = align(
    VWAP.calculate({ high: highs, low: lows, close: closes, volume: volumes }),
    points.length,
  );
  const mfi = align(
    MFI.calculate({
      high: highs,
      low: lows,
      close: closes,
      volume: volumes,
      period: 14,
    }),
    points.length,
  );
  const psar = align(
    PSAR.calculate({ step: 0.02, max: 0.2, high: highs, low: lows }),
    points.length,
  );
  const adx = align(
    ADX.calculate({ period: 14, high: highs, low: lows, close: closes }),
    points.length,
  );
  const avgVolume = rollingAverage(volumes, 20);

  const filterHas = (id: FilterId) => config.filters.includes(id);

  const signalAt = (
    index: number,
  ): { buy: boolean; sell: boolean } => {
    const candle = points[index];
    const previous = points[index - 1];
    const bb = bands[index];
    const previousBb = bands[index - 1];
    const stoch = stochRsi[index];
    const previousStoch = stochRsi[index - 1];
    const macdValue = macd[index]?.histogram;
    const psarValue = psar[index];
    const flags: Record<SignalId, { buy: boolean; sell: boolean }> = {
      ema_cross: {
        buy: (ema12[index] ?? 0) > (ema26[index] ?? Number.POSITIVE_INFINITY),
        sell: (ema12[index] ?? Number.POSITIVE_INFINITY) < (ema26[index] ?? 0),
      },
      triple_ema: {
        buy:
          (ema8[index] ?? 0) > (ema21[index] ?? Number.POSITIVE_INFINITY) &&
          (ema21[index] ?? 0) > (ema55[index] ?? Number.POSITIVE_INFINITY),
        sell: (ema8[index] ?? Number.POSITIVE_INFINITY) < (ema21[index] ?? 0),
      },
      macd_hist: {
        buy: (macdValue ?? 0) > 0,
        sell: (macdValue ?? 0) < 0,
      },
      rsi_reversion: {
        buy: (rsi[index] ?? 100) < 30,
        sell: (rsi[index] ?? 0) > 70,
      },
      stoch_rsi: {
        buy:
          stoch !== undefined &&
          previousStoch !== undefined &&
          previousStoch.k < 20 &&
          stoch.k > stoch.d,
        sell: stoch !== undefined && stoch.k > 80 && stoch.k < stoch.d,
      },
      bb_breakout: {
        buy: bb !== undefined && candle.close > bb.upper,
        sell: bb !== undefined && candle.close < bb.middle,
      },
      bb_bounce: {
        buy:
          bb !== undefined &&
          previousBb !== undefined &&
          previous.close < previousBb.lower &&
          candle.close >= bb.lower,
        sell: bb !== undefined && candle.close >= bb.upper,
      },
      vwap_reclaim: {
        buy: vwap[index] !== undefined && candle.close > vwap[index]!,
        sell: vwap[index] !== undefined && candle.close < vwap[index]!,
      },
      mfi_flow: {
        buy: (mfi[index] ?? 100) < 25,
        sell: (mfi[index] ?? 0) > 80,
      },
      psar_flip: {
        buy: psarValue !== undefined && psarValue < lows[index],
        sell: psarValue !== undefined && psarValue > highs[index],
      },
    };

    const chosen = config.signals.map((id) => flags[id]);
    return {
      buy:
        config.combineMode === "AND"
          ? chosen.length > 0 && chosen.every((flag) => flag.buy)
          : chosen.some((flag) => flag.buy),
      sell: chosen.some((flag) => flag.sell),
    };
  };

  const notes = new Set<string>();
  const filtersPass = (index: number): boolean => {
    if (filterHas("min_liquidity")) {
      if (context.reserveUsd == null) {
        notes.add("Liquidity filter skipped: pool reserve was not available.");
      } else if (context.reserveUsd < (config.minReserveUsd ?? MIN_RESERVE_USD)) {
        return false;
      }
    }
    if (filterHas("pool_age")) {
      if (context.poolAgeHours == null) {
        notes.add("Pool-age filter skipped: pool age was not available.");
      } else if (context.poolAgeHours < MIN_POOL_AGE_HOURS) {
        return false;
      }
    }
    if (filterHas("adx_trend")) {
      if ((adx[index]?.adx ?? 0) <= MIN_ADX) {
        return false;
      }
    }
    if (filterHas("volume_spike")) {
      if (volumes[index] <= avgVolume[index] * VOLUME_SPIKE_MULTIPLE) {
        return false;
      }
    }
    if (filterHas("buy_pressure")) {
      if (context.recentBuyRatio != null) {
        if (context.recentBuyRatio < MIN_BUY_RATIO) {
          return false;
        }
      } else {
        notes.add("Buy-pressure filter used the candle proxy: pool buy ratio was not available.");
        if (!(closes[index] > opens[index] && volumes[index] >= avgVolume[index])) {
          return false;
        }
      }
    }
    return true;
  };

  const trades: BacktestTrade[] = [];
  const slippages: number[] = [];
  let equity = 1;
  let rawEquity = 1;
  let peak = 1;
  let maxDrawdown = 0;
  let position: {
    entryTime: number;
    entryPrice: number;
    rawEntryPrice: number;
    stop: number | null;
    peakPrice: number;
  } | null = null;

  const closePosition = (
    index: number,
    price: number,
    reason: BacktestTrade["reason"],
  ) => {
    if (!position) {
      return;
    }
    const exitSlippage = slippagePct(context.reserveUsd, equity);
    const execPrice = price * (1 - exitSlippage);
    const returnPct = (execPrice / position.entryPrice - 1) * 100 - FEES_PCT;
    const rawReturnPct =
      (price / position.rawEntryPrice - 1) * 100 - FEES_PCT;
    slippages.push(exitSlippage);
    trades.push({
      entryTime: position.entryTime,
      exitTime: points[index].time,
      entryPrice: position.entryPrice,
      exitPrice: execPrice,
      returnPct,
      rawReturnPct,
      reason,
    });
    equity *= 1 + returnPct / 100;
    rawEquity *= 1 + rawReturnPct / 100;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, ((peak - equity) / peak) * 100);
    position = null;
  };

  for (let index = WARMUP; index < points.length; index += 1) {
    const candle = points[index];
    const signal = signalAt(index);

    if (position) {
      position.peakPrice = Math.max(
        position.peakPrice,
        candle.high ?? candle.close,
      );
      if (filterHas("atr_stop") && atr[index] !== undefined) {
        const trail = position.peakPrice - atr[index]! * ATR_STOP_MULTIPLE;
        position.stop =
          position.stop === null ? trail : Math.max(position.stop, trail);
      }
      const stopHit = position.stop !== null && candle.close < position.stop;
      if (stopHit || signal.sell) {
        closePosition(index, candle.close, stopHit ? "stop" : "signal");
      }
    } else if (signal.buy && filtersPass(index)) {
      const entrySlippage = slippagePct(context.reserveUsd, equity);
      const execPrice = candle.close * (1 + entrySlippage);
      slippages.push(entrySlippage);
      position = {
        entryTime: candle.time,
        entryPrice: execPrice,
        rawEntryPrice: candle.close,
        stop:
          filterHas("atr_stop") && atr[index] !== undefined
            ? execPrice - atr[index]! * ATR_STOP_MULTIPLE
            : null,
        peakPrice: execPrice,
      };
    }
  }

  if (position) {
    const last = points[points.length - 1];
    closePosition(points.length - 1, last.close, "end");
  }

  const wins = trades.filter((trade) => trade.returnPct > 0).length;
  if (context.reserveUsd == null) {
    notes.add("Liquidity-adjusted return equals raw: pool reserve was not available.");
  }

  return {
    address,
    netReturnPct: (equity - 1) * 100,
    rawReturnPct: (rawEquity - 1) * 100,
    winRatePct: trades.length > 0 ? (wins / trades.length) * 100 : 0,
    totalTrades: trades.length,
    maxDrawdownPct: maxDrawdown,
    averageSlippagePct:
      slippages.length > 0
        ? (slippages.reduce((sum, value) => sum + value, 0) /
            slippages.length) *
          100
        : 0,
    trades,
    start: points[WARMUP]?.time ?? null,
    end: points[points.length - 1]?.time ?? null,
    note: notes.size > 0 ? [...notes].join(" ") : null,
  };
}
