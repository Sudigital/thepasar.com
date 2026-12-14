import { describe, expect, it } from "vitest";

import { predictionStatus } from "@/lib/trading-view";
import type { Prediction } from "@/lib/types";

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
});
