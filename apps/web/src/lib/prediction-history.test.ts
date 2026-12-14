import { describe, expect, it } from "vitest";

import {
  mergePredictionHistory,
  predictionHistoryPlan,
} from "@/lib/prediction-history";
import type { HistorySeries, Prediction } from "@/lib/types";

const NOW = 1_760_000_000;
const HOUR = 3_600;
const DAY = 86_400;

function prediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    id: "p1",
    address: "mint",
    direction: "up",
    targetPrice: 2,
    entryPrice: 1,
    horizonHours: 168,
    note: null,
    createdAt: new Date((NOW - 10 * HOUR) * 1_000).toISOString(),
    ...overrides,
  };
}

describe("predictionHistoryPlan", () => {
  it("fetches hourly history from the earliest prediction entry", () => {
    const plan = predictionHistoryPlan(
      [
        prediction({
          createdAt: new Date((NOW - 10 * HOUR) * 1_000).toISOString(),
        }),
      ],
      NOW,
    );

    expect(plan.chunks).toEqual([["mint"]]);
    expect(plan.hourlyLimit).toBe(12);
    expect(plan.dailyLimit).toBeNull();
  });

  it("adds daily history for predictions older than the hourly cap", () => {
    const plan = predictionHistoryPlan(
      [
        prediction({
          createdAt: new Date((NOW - 700 * HOUR) * 1_000).toISOString(),
        }),
      ],
      NOW,
    );

    expect(plan.hourlyLimit).toBe(500);
    expect(plan.dailyLimit).toBe(32);
  });

  it("chunks addresses into API-sized requests", () => {
    const predictions = Array.from({ length: 8 }, (_, index) =>
      prediction({
        id: `p${index}`,
        address: `mint-${index}`,
        createdAt: new Date((NOW - 2 * HOUR) * 1_000).toISOString(),
      }),
    );

    expect(predictionHistoryPlan(predictions, NOW).chunks).toEqual([
      ["mint-0", "mint-1", "mint-2", "mint-3", "mint-4", "mint-5"],
      ["mint-6", "mint-7"],
    ]);
  });
});

describe("mergePredictionHistory", () => {
  it("keeps older daily points and prefers hourly points for the recent window", () => {
    const hourly: HistorySeries[] = [
      {
        address: "mint",
        pool: "p",
        points: [
          { time: NOW - 2 * HOUR, close: 1, high: 1.1 },
          { time: NOW - HOUR, close: 1.2, high: 1.3 },
        ],
      },
    ];
    const daily: HistorySeries[] = [
      {
        address: "mint",
        pool: "p",
        points: [
          { time: NOW - 5 * DAY, close: 0.9, high: 1.0 },
          { time: NOW - 2 * HOUR, close: 1, high: 9 },
          { time: NOW - HOUR, close: 1.2, high: 9 },
        ],
      },
    ];

    const merged = mergePredictionHistory(hourly, daily, ["mint"]);

    expect(merged).toHaveLength(1);
    expect(merged[0].points.map((point) => point.time)).toEqual([
      NOW - 5 * DAY,
      NOW - 2 * HOUR,
      NOW - HOUR,
    ]);
    expect(merged[0].points[0].high).toBe(1.0);
    expect(merged[0].points[1].high).toBe(1.1);
  });

  it("returns daily points when hourly history is unavailable", () => {
    const daily: HistorySeries[] = [
      {
        address: "mint",
        pool: "p",
        points: [{ time: NOW - DAY, close: 1 }],
      },
    ];

    expect(
      mergePredictionHistory([], daily, ["mint"])[0].points,
    ).toHaveLength(1);
  });
});
