import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PredictionList } from "@/components/prediction-list";
import type { HistoryPoint, HistorySeries, Prediction } from "@/lib/types";

const CREATED = "2026-12-14T00:00:00.000Z";
const START = Date.parse(CREATED) / 1_000;
const PREDICTION: Prediction = {
  id: "p1",
  address: "mint",
  direction: "up",
  targetPrice: 110,
  entryPrice: 100,
  horizonHours: 24,
  note: null,
  createdAt: CREATED,
};
const POINTS: HistoryPoint[] = [
  { time: START + 600, close: 100, open: 100, high: 101, low: 99, volume: 1 },
  { time: START + 1_800, close: 104, open: 103, high: 111, low: 103, volume: 1 },
];
const HISTORY: HistorySeries[] = [{ address: "mint", pool: "pool", points: POINTS }];

describe("PredictionList", () => {
  it("marks a wick hit after price falls back", () => {
    render(
      <PredictionList
        predictions={[PREDICTION]}
        prices={{ mint: 104 }}
        history={HISTORY}
      />,
    );

    expect(screen.getByText("Hit")).toBeInTheDocument();
  });
});
