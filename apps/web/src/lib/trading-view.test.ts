import { describe, expect, it } from "vitest";

import { predictionStatus } from "@/lib/trading-view";
import type { HistoryPoint, Prediction } from "@/lib/types";

function prediction(overrides: Partial<Prediction>): Prediction {
  return {
    id: "p1",
    address: "mint",
    direction: "up",
    targetPrice: 0.12,
    entryPrice: 0.1,
    horizonHours: 24,
    note: null,
    createdAt: "2026-12-14T15:00:00.000Z",
    ...overrides,
  };
}

describe("predictionStatus", () => {
  it("marks a wrong-side target invalid before calling it a hit", () => {
    expect(
      predictionStatus(
        prediction({ direction: "up", entryPrice: 0.1141, targetPrice: 0.01 }),
        0.1141,
        Date.parse("2026-12-14T16:00:00.000Z") / 1_000,
      ),
    ).toBe("Invalid");
  });

  it("keeps a valid up target hit when price crosses it", () => {
    expect(
      predictionStatus(
        prediction({ direction: "up", entryPrice: 0.1, targetPrice: 0.12 }),
        0.125,
        Date.parse("2026-12-14T16:00:00.000Z") / 1_000,
      ),
    ).toBe("Hit");
  });

  it("marks a live hit when history has no crossing", () => {
    const created = Date.parse("2026-12-14T15:00:00.000Z") / 1_000;
    const points: HistoryPoint[] = [
      { time: created + 600, close: 100, open: 100, high: 101, low: 99, volume: 1 },
      { time: created + 1_800, close: 103, open: 102, high: 104, low: 102, volume: 1 },
    ];

    expect(
      predictionStatus(
        prediction({ direction: "up", entryPrice: 100, targetPrice: 110 }),
        111,
        created + 3_600,
        points,
      ),
    ).toBe("Hit");
  });

  it("ignores a live price crossing after expiry", () => {
    const created = Date.parse("2026-12-14T15:00:00.000Z") / 1_000;
    const points: HistoryPoint[] = [
      { time: created + 600, close: 100, open: 100, high: 101, low: 99, volume: 1 },
    ];

    expect(
      predictionStatus(
        prediction({
          direction: "up",
          entryPrice: 100,
          targetPrice: 110,
          horizonHours: 1,
        }),
        111,
        created + 7_200,
        points,
      ),
    ).toBe("Missed");
  });

  it("marks a wick hit even after the price falls back", () => {
    const created = Date.parse("2026-12-14T15:00:00.000Z") / 1_000;
    const points: HistoryPoint[] = [
      { time: created + 600, close: 100, open: 100, high: 101, low: 99, volume: 1 },
      { time: created + 3_600, close: 104, open: 103, high: 111, low: 103, volume: 1 },
      { time: created + 7_200, close: 104, open: 104, high: 105, low: 103, volume: 1 },
    ];

    expect(
      predictionStatus(
        prediction({ direction: "up", entryPrice: 100, targetPrice: 110 }),
        104,
        created + 7_200,
        points,
      ),
    ).toBe("Hit");
  });
});
