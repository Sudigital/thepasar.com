import { describe, expect, it } from "vitest";

import { closedCandlePoints, runBacktest } from "@/lib/backtest";
import { parseStrategyJson, type StrategyConfig } from "@/lib/strategy";

function candle(time: number) {
  return {
    time,
    open: 1,
    high: 1,
    low: 1,
    close: 1,
    volume: 1,
  };
}

function trendingSeries(length = 160) {
  return Array.from({ length }, (_, index) => {
    const close = 1 + index * 0.01 + Math.sin(index / 5) * 0.02;
    return {
      time: 1_760_000_000 + index * 3_600,
      open: close * 0.998,
      high: close * 1.01,
      low: close * 0.99,
      close,
      volume: 1_000 + (index % 12) * 160,
    };
  });
}

describe("closedCandlePoints", () => {
  it("drops the candle whose hourly bucket is still open", () => {
    const points = [candle(0), candle(3_600), candle(7_200)];
    expect(closedCandlePoints(points, 8_400).map((point) => point.time)).toEqual([
      0, 3_600,
    ]);
    expect(closedCandlePoints(points, 10_800).map((point) => point.time)).toEqual([
      0, 3_600, 7_200,
    ]);
  });

  it("honors a non-hourly interval", () => {
    const points = [candle(0), candle(300), candle(600)];
    expect(closedCandlePoints(points, 700, 300)).toHaveLength(2);
  });
});

describe("runBacktest", () => {
  it("honors the liquidity floor when a reserve is supplied", () => {
    const result = runBacktest(
      "bonk",
      trendingSeries(),
      {
        name: "Test",
        signals: ["ema_cross"],
        combineMode: "AND",
        filters: ["min_liquidity"],
        minReserveUsd: 50_000,
      },
      { reserveUsd: 10_000 },
    );
    expect(result.totalTrades).toBe(0);
    expect(result.note).toBeNull();
  });

  it("trades an EMA cross series and returns raw and adjusted metrics", () => {
    const result = runBacktest("bonk", trendingSeries(), {
      name: "Test",
      signals: ["ema_cross"],
      combineMode: "AND",
      filters: ["atr_stop"],
    });
    expect(result.totalTrades).toBeGreaterThan(0);
    expect(Number.isFinite(result.netReturnPct)).toBe(true);
    expect(Number.isFinite(result.rawReturnPct)).toBe(true);
    expect(result.winRatePct).toBeGreaterThanOrEqual(0);
    expect(result.winRatePct).toBeLessThanOrEqual(100);
  });

  it("subtracts reserve-based slippage from the adjusted return", () => {
    const result = runBacktest(
      "bonk",
      trendingSeries(),
      {
        name: "Test",
        signals: ["ema_cross"],
        combineMode: "AND",
        filters: [],
      },
      { reserveUsd: 5_000 },
    );
    expect(result.totalTrades).toBeGreaterThan(0);
    expect(result.averageSlippagePct).toBeGreaterThan(0);
    expect(result.netReturnPct).toBeLessThan(result.rawReturnPct);
  });

  it("gates entries with pool age and buy pressure from history metadata", () => {
    const config: StrategyConfig = {
      name: "Gated",
      signals: ["ema_cross"],
      combineMode: "AND",
      filters: ["pool_age", "buy_pressure"],
    };
    expect(
      runBacktest("bonk", trendingSeries(), config, {
        poolAgeHours: 12,
        recentBuyRatio: 0.7,
      }).totalTrades,
    ).toBe(0);
    expect(
      runBacktest("bonk", trendingSeries(), config, {
        poolAgeHours: 48,
        recentBuyRatio: 0.4,
      }).totalTrades,
    ).toBe(0);
    expect(
      runBacktest("bonk", trendingSeries(), config, {
        poolAgeHours: 48,
        recentBuyRatio: 0.7,
      }).totalTrades,
    ).toBeGreaterThan(0);
  });

  it("runs every source signal module", () => {
    const signals = [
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
    for (const signal of signals) {
      const result = runBacktest("bonk", trendingSeries(), {
        name: signal,
        signals: [signal],
        combineMode: "AND",
        filters: [],
      });
      expect(Number.isFinite(result.netReturnPct)).toBe(true);
      expect(result.totalTrades).toBeGreaterThanOrEqual(0);
    }
  });

  it("parses every source signal and filter id", () => {
    const config = {
      name: "Full catalog",
      signals: [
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
      ],
      combineMode: "OR",
      filters: [
        "min_liquidity",
        "pool_age",
        "adx_trend",
        "volume_spike",
        "buy_pressure",
        "atr_stop",
      ],
    };
    const parsed = parseStrategyJson(JSON.stringify(config));
    expect(parsed.errors).toEqual([]);
    expect(parsed.config?.signals).toHaveLength(10);
    expect(parsed.config?.filters).toHaveLength(6);
  });
});
