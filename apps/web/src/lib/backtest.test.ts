import { describe, expect, it } from "vitest";
import { closedCandlePoints, runBacktest } from "@/lib/backtest";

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
});

describe("runBacktest", () => {
  it("honors the liquidity floor when a reserve is supplied", () => {
    const points = Array.from({ length: 140 }, (_, index) => {
      const close = 1 + Math.sin(index / 7) * 0.15 + index * 0.002;
      return {
        time: 1_760_000_000 + index * 3_600,
        open: close * 0.998,
        high: close * 1.01,
        low: close * 0.99,
        close,
        volume: 1_000 + (index % 12) * 160,
      };
    });
    const result = runBacktest(
      "bonk",
      points,
      {
        name: "Test",
        signals: ["ema_cross"],
        combineMode: "AND",
        filters: ["min_liquidity"],
        minReserveUsd: 50_000,
      },
      10_000,
    );
    expect(result.totalTrades).toBe(0);
    expect(result.note).toBeNull();
  });

  it("trades an EMA cross series and returns metrics", () => {
    const points = Array.from({ length: 140 }, (_, index) => {
      const close = 1 + Math.sin(index / 7) * 0.15 + index * 0.002;
      return {
        time: 1_760_000_000 + index * 3_600,
        open: close * 0.998,
        high: close * 1.01,
        low: close * 0.99,
        close,
        volume: 1_000 + (index % 12) * 160,
      };
    });
    const result = runBacktest("bonk", points, {
      name: "Test",
      signals: ["ema_cross"],
      combineMode: "AND",
      filters: ["atr_stop"],
    });
    expect(result.totalTrades).toBeGreaterThan(0);
    expect(Number.isFinite(result.netReturnPct)).toBe(true);
    expect(result.winRatePct).toBeGreaterThanOrEqual(0);
    expect(result.winRatePct).toBeLessThanOrEqual(100);
  });
});
