import { describe, expect, it } from "vitest";

import {
  FORECAST_MODEL_IDS,
  runForecast,
  type ForecastModelId,
} from "@/lib/prediction";
import type { HistoryPoint } from "@/lib/types";

function series(length = 140): HistoryPoint[] {
  return Array.from({ length }, (_, index) => {
    const close = 1 + Math.sin(index / 7) * 0.08 + index * 0.002;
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

function forecast(model: ForecastModelId, horizon = 12) {
  return runForecast({
    address: "bonk",
    points: series(),
    model,
    horizon,
    intervalSecs: 3_600,
  });
}

describe("runForecast", () => {
  it("returns an ordered percentile cone for every model", () => {
    for (const model of FORECAST_MODEL_IDS) {
      const result = forecast(model);
      expect(result.cone).toHaveLength(12);
      for (const point of result.cone) {
        expect(point.p10).toBeLessThanOrEqual(point.p50);
        expect(point.p50).toBeLessThanOrEqual(point.p90);
        expect(point.p10).toBeGreaterThan(0);
        expect(Number.isFinite(point.p10)).toBe(true);
        expect(Number.isFinite(point.p90)).toBe(true);
      }
      for (let index = 1; index < result.cone.length; index += 1) {
        expect(result.cone[index].time).toBeGreaterThan(
          result.cone[index - 1].time,
        );
      }
    }
  });

  it("is deterministic for a token, candle, and model", () => {
    for (const model of FORECAST_MODEL_IDS) {
      expect(forecast(model)).toEqual(forecast(model));
    }
  });

  it("reports Markov next-candle odds that add up to 100", () => {
    for (const model of FORECAST_MODEL_IDS) {
      const { nextCandleProb } = forecast(model);
      const total =
        nextCandleProb.upPct +
        nextCandleProb.flatPct +
        nextCandleProb.downPct;
      expect(total).toBeGreaterThan(99.8);
      expect(total).toBeLessThan(100.2);
    }
  });

  it("changes the median path when the model changes", () => {
    const gbm = forecast("monte_carlo_gbm");
    const atr = forecast("atr_volatility_cone");
    expect(gbm.cone.at(-1)?.p50).not.toBeCloseTo(atr.cone.at(-1)?.p50 ?? 0, 7);
  });

  it("honors the requested horizon", () => {
    expect(forecast("monte_carlo_gbm", 6).cone).toHaveLength(6);
    expect(forecast("monte_carlo_gbm", 24).cone).toHaveLength(24);
  });

  it("explains a short history instead of inventing a cone", () => {
    const result = runForecast({
      address: "bonk",
      points: series(10),
      model: "monte_carlo_gbm",
      horizon: 12,
      intervalSecs: 3_600,
    });
    expect(result.cone).toEqual([]);
    expect(result.note).toMatch(/at least 30 closed candles/i);
  });
});
