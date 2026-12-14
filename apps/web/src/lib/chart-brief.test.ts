import { describe, expect, it } from "vitest";

import { buildChartBriefToken, localChartBrief } from "@/lib/chart-brief";
import type { ChartBriefInput, HistoryPoint } from "@/lib/types";

const INPUT: ChartBriefInput = {
  timeframe: "15m",
  tokens: [
    {
      address: "mint-a",
      symbol: "BONK",
      name: "Bonk",
      priceLabel: "$0.10",
      changePct: -3.2,
      strategy: null,
      prediction: {
        direction: "up",
        targetPrice: 0.12,
        horizonHours: 24,
        status: "Open",
        jevNoul: 0.7,
      },
      forecast: {
        model: "Monte Carlo GBM",
        horizon: 12,
        expectedMovePct: 0.8,
        regime: "trending up",
        upPct: 50,
        flatPct: 30,
        downPct: 20,
      },
      signal: null,
    },
  ],
};

describe("localChartBrief", () => {
  it("builds a safe local fallback with actions", () => {
    const brief = localChartBrief(INPUT);
    expect(brief.source).toBe("local");
    expect(brief.messages).toHaveLength(2);
    expect(brief.messages[1].tokenAddress).toBe("mint-a");
    expect(brief.messages[1].stance).toBe("reduce-risk");
    expect(brief.messages[1].actions.map((action) => action.kind)).toEqual([
      "open_token",
      "add_rule",
    ]);
  });

  it("builds a token snapshot from strategy, prediction, and forecast inputs", () => {
    const created = "2026-12-14T15:00:00.000Z";
    const start = Date.parse(created) / 1_000;
    const points: HistoryPoint[] = [
      { time: start + 600, close: 100, open: 100, high: 101, low: 99, volume: 1 },
      { time: start + 1_800, close: 104, open: 103, high: 111, low: 103, volume: 1 },
    ];
    const token = buildChartBriefToken({
      address: "mint-a",
      symbol: "$BONK",
      name: "Bonk",
      price: 104,
      changePct: -3.2,
      savedStrategy: {
        id: "strategy-1",
        name: "Momentum",
        addresses: ["mint-a"],
        config: {
          name: "Momentum",
          signals: ["ema_cross"],
          combineMode: "AND",
          filters: ["min_liquidity"],
        },
        intervalSecs: 300,
        telegramEnabled: true,
        results: [
          {
            address: "mint-a",
            netReturnPct: 12.4,
            winRatePct: 57,
            totalTrades: 7,
          },
        ],
        createdAt: created,
      },
      predictions: [
        {
          id: "p1",
          address: "mint-a",
          direction: "up",
          targetPrice: 110,
          entryPrice: 100,
          horizonHours: 24,
          note: null,
          createdAt: created,
        },
      ],
      points,
      now: start + 7_200,
      signalMode: "conservative",
    });

    expect(token.symbol).toBe("BONK");
    expect(token.priceLabel).toContain("104");
    expect(token.strategy?.name).toBe("Momentum");
    expect(token.strategy?.netReturnPct).toBe(12.4);
    expect(token.prediction?.status).toBe("Hit");
    expect(token.signal?.action).toBeDefined();
  });

  it("uses the deterministic signal stance and score", () => {
    const brief = localChartBrief({
      ...INPUT,
      tokens: [
        {
          ...INPUT.tokens[0],
          signal: {
            score: 38,
            action: "Avoid",
            conviction: "high",
            reasons: ["Two bearish drivers"],
            bullishDrivers: 0,
            bearishDrivers: 2,
          },
        },
      ],
    });
    expect(brief.messages[1].stance).toBe("reduce-risk");
    expect(brief.messages[1].body).toContain("signal Avoid 38");
  });
})
