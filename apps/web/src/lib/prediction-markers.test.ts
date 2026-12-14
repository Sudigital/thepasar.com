import { describe, expect, it } from "vitest";

import { buildPredictionMarker } from "@/lib/prediction-markers";
import type { HistoryPoint, Prediction } from "@/lib/types";

const BASE = 100;
const NOW = 1_760_100_000;

function point(
  time: number,
  close: number,
  high = close,
  low = close,
): HistoryPoint {
  return { time, close, high, low, open: close, volume: 1 };
}

function prediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    id: "p1",
    address: "mint",
    direction: "up",
    targetPrice: 110,
    horizonHours: 24,
    note: null,
    createdAt: new Date((NOW - 10 * 3_600) * 1_000).toISOString(),
    ...overrides,
  };
}

describe("buildPredictionMarker", () => {
  it("marks a wick hit at the first crossing candle", () => {
    const marker = buildPredictionMarker(
      prediction(),
      [point(NOW - 12 * 3_600, 100), point(NOW - 9 * 3_600, 111, 112)],
      BASE,
      NOW,
    );
    expect(marker?.status).toBe("Hit");
    expect(marker?.outcomeTime).toBe(NOW - 9 * 3_600);
    expect(marker?.outcomePct).toBeCloseTo(10);
  });

  it("marks a down call when the low touches the target", () => {
    const marker = buildPredictionMarker(
      prediction({ direction: "down", targetPrice: 90 }),
      [point(NOW - 12 * 3_600, 100), point(NOW - 8 * 3_600, 92, 93, 89)],
      BASE,
      NOW,
    );
    expect(marker?.status).toBe("Hit");
  });

  it("marks a live price crossing as a hit when history has no crossing", () => {
    const marker = buildPredictionMarker(
      prediction(),
      [point(NOW - 12 * 3_600, 100), point(NOW - 3_600, 104)],
      BASE,
      NOW,
      111,
    );
    expect(marker?.status).toBe("Hit");
    expect(marker?.outcomeTime).toBe(NOW);
    expect(marker?.outcomePct).toBeCloseTo(10);
  });

  it("marks a miss at expiry close", () => {
    const marker = buildPredictionMarker(
      prediction({ horizonHours: 1 }),
      [
        point(NOW - 12 * 3_600, 100),
        point(NOW - 9.5 * 3_600, 101),
      ],
      BASE,
      NOW,
    );
    expect(marker?.status).toBe("Missed");
    expect(marker?.outcomePct).toBeCloseTo(1);
  });

  it("keeps an unexpired call open at the latest price", () => {
    const marker = buildPredictionMarker(
      prediction(),
      [point(NOW - 12 * 3_600, 100), point(NOW - 3_600, 104)],
      BASE,
      NOW,
    );
    expect(marker?.status).toBe("Open");
    expect(marker?.outcomeTime).toBe(NOW);
    expect(marker?.outcomePct).toBeCloseTo(4);
  });

  it("places an open call at the live price", () => {
    const marker = buildPredictionMarker(
      prediction(),
      [point(NOW - 12 * 3_600, 100), point(NOW - 3_600, 104)],
      BASE,
      NOW,
      105,
    );
    expect(marker?.status).toBe("Open");
    expect(marker?.outcomeTime).toBe(NOW);
    expect(marker?.outcomePct).toBeCloseTo(5);
  });

  it("uses the stored entry price instead of a candle", () => {
    const marker = buildPredictionMarker(
      prediction({
        entryPrice: 105,
        entryAt: new Date((NOW - 5 * 3_600) * 1_000).toISOString(),
      }),
      [point(NOW - 5 * 3_600, 100), point(NOW - 3_600, 104)],
      BASE,
      NOW,
    );
    expect(marker?.entryPct).toBeCloseTo(5);
    expect(marker?.entryApproximate).toBe(false);
  });

  it("does not draw a wrong-side stored target", () => {
    const marker = buildPredictionMarker(
      prediction({ direction: "up", entryPrice: 105, targetPrice: 100 }),
      [point(NOW - 12 * 3_600, 104), point(NOW - 3_600, 104)],
      BASE,
      NOW,
    );
    expect(marker).toBeNull();
  });

  it("falls back to the nearest candle for old calls", () => {
    const marker = buildPredictionMarker(
      prediction(),
      [point(NOW - 11 * 3_600, 101), point(NOW - 9 * 3_600, 104)],
      BASE,
      NOW,
    );
    expect(marker?.entryPrice).toBe(101);
    expect(marker?.entryApproximate).toBe(true);
  });
});
