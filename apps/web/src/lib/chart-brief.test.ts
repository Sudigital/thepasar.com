import { describe, expect, it } from "vitest";

import { localChartBrief } from "@/lib/chart-brief";
import type { ChartBriefInput } from "@/lib/types";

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
