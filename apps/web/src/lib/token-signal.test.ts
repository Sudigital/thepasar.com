import { beforeEach, describe, expect, it } from "vitest";

import {
  resetSignalHysteresis,
  scoreTokenSignal,
  signalFromChartToken,
} from "@/lib/token-signal";
import type { ChartBriefToken } from "@/lib/types";

beforeEach(() => {
  resetSignalHysteresis();
});

describe("scoreTokenSignal", () => {
  it("returns a high-conviction buy when strategy, forecast, JEV, and momentum agree", () => {
    const signal = scoreTokenSignal({
      changePct: 1.2,
      strategy: {
        name: "Momentum",
        signals: ["ema_cross", "psar_flip"],
        filters: ["min_liquidity", "atr_stop"],
        combineMode: "AND",
        netReturnPct: 12.4,
        winRatePct: 57,
        totalTrades: 7,
      },
      prediction: {
        direction: "up",
        targetPrice: 0.12,
        horizonHours: 24,
        status: "Hit",
        jevNoul: 0.72,
      },
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: 1.2,
        regime: "TRENDING_UP",
        upPct: 52,
        flatPct: 22,
        downPct: 26,
      },
    });
    expect(signal.action).toBe("Buy");
    expect(signal.conviction).toBe("high");
    expect(signal.score).toBeGreaterThanOrEqual(70);
    expect(signal.bullishDrivers).toBeGreaterThanOrEqual(2);
    expect(signal.reasons).toContain("Prediction hit");
  });

  it("returns high-conviction avoid when bearish drivers align", () => {
    const signal = scoreTokenSignal({
      changePct: -1.4,
      strategy: {
        name: "Risk",
        signals: ["ema_cross"],
        filters: [],
        combineMode: "AND",
        netReturnPct: -9.2,
        winRatePct: 41,
        totalTrades: 9,
      },
      prediction: {
        direction: "down",
        targetPrice: 0.08,
        horizonHours: 24,
        status: "Missed",
        jevNoul: 0.28,
      },
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: -1.1,
        regime: "TRENDING_DOWN",
        upPct: 20,
        flatPct: 20,
        downPct: 60,
      },
    });
    expect(signal.action).toBe("Avoid");
    expect(signal.bearishDrivers).toBeGreaterThanOrEqual(2);
  });

  it("stays neutral without evidence", () => {
    const signal = scoreTokenSignal({
      changePct: 0,
      strategy: null,
      prediction: null,
      forecast: null,
    });
    expect(signal.action).toBe("Watch");
    expect(signal.conviction).toBe("low");
    expect(signal.score).toBe(50);
  });

  it("does not buy when a bearish driver conflicts with aligned bullish drivers", () => {
    const signal = scoreTokenSignal({
      mode: "balanced",
      changePct: 1.2,
      strategy: {
        name: "Momentum",
        signals: ["ema_cross"],
        filters: [],
        combineMode: "AND",
        netReturnPct: 12.4,
        winRatePct: 57,
        totalTrades: 7,
      },
      prediction: {
        direction: "down",
        targetPrice: 0.08,
        horizonHours: 24,
        status: "Missed",
        jevNoul: 0.72,
      },
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: 1.2,
        regime: "TRENDING_UP",
        upPct: 52,
        flatPct: 22,
        downPct: 26,
      },
    });

    expect(signal.bullishDrivers).toBeGreaterThanOrEqual(2);
    expect(signal.bearishDrivers).toBeGreaterThanOrEqual(1);
    expect(signal.score).toBeGreaterThanOrEqual(60);
    expect(signal.action).toBe("Watch");
  });

  it("keeps Watch when a score drifts just below the avoid boundary", () => {
    const input = {
      mode: "aggressive" as const,
      changePct: -1.4,
      strategy: null,
      prediction: {
        direction: "down" as const,
        targetPrice: 0.08,
        horizonHours: 24,
        status: "Missed",
        jevNoul: 0.28,
      },
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: -1.1,
        regime: "TRENDING_DOWN",
        upPct: 20,
        flatPct: 20,
        downPct: 60,
      },
    };
    expect(scoreTokenSignal(input).action).toBe("Avoid");
    expect(
      scoreTokenSignal({ ...input, previousAction: "Watch" }).action,
    ).toBe("Watch");
  });

  it("holds prior action per token in the chart signal", () => {
    const base: ChartBriefToken = {
      address: "mint-hysteresis",
      symbol: "HYST",
      name: "Hysteresis",
      priceLabel: "$1.00",
      changePct: 0,
      strategy: null,
      prediction: null,
      forecast: null,
      signal: null,
    };
    expect(signalFromChartToken(base, "aggressive").action).toBe("Watch");
    const bearish: ChartBriefToken = {
      ...base,
      changePct: -1.4,
      prediction: {
        direction: "down",
        targetPrice: 0.9,
        horizonHours: 24,
        status: "Missed",
        jevNoul: 0.28,
      },
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: -1.1,
        regime: "TRENDING_DOWN",
        upPct: 20,
        flatPct: 20,
        downPct: 60,
      },
    };
    expect(signalFromChartToken(bearish, "aggressive").action).toBe("Watch");
  });

  it("lets the user choose conservative, balanced, or aggressive buy gates", () => {
    const input = {
      changePct: 0.2,
      strategy: null,
      prediction: null,
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: 0.1,
        regime: "RANGING",
        upPct: 28,
        flatPct: 50,
        downPct: 22,
      },
    };
    expect(scoreTokenSignal({ ...input, mode: "conservative" }).action).toBe(
      "Watch",
    );
    expect(scoreTokenSignal({ ...input, mode: "aggressive" }).action).toBe(
      "Buy",
    );
  });
})
