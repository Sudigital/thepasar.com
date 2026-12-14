import { describe, expect, it } from "vitest";

import {
  buildChartData,
  chartExtent,
  clipPredictionLine,
  cursorPoint,
  prepareSeries,
  truncateText,
  watchlistLabels,
} from "@/lib/chart";
import type { HistorySeries } from "@/lib/types";

const SERIES: HistorySeries[] = [
  {
    address: "a",
    pool: "pool-a",
    points: [
      { time: 1, close: 2 },
      { time: 2, close: 3 },
    ],
  },
  {
    address: "b",
    pool: "pool-b",
    points: [
      { time: 1, close: 10 },
      { time: 2, close: 5 },
    ],
  },
];

describe("prepareSeries", () => {
  it("normalizes each series to percent change from its first close", () => {
    const prepared = prepareSeries(SERIES, { a: "BONK" });

    expect(prepared[0].points[1].pct).toBeCloseTo(50);
    expect(prepared[1].points[1].pct).toBeCloseTo(-50);
    expect(prepared[0].label).toBe("BONK");
    expect(prepared[1].label).toBe("b");
    expect(prepared[0].lastPrice).toBe(3);
    expect(prepared[0].key).toBe("s0");
    expect(prepared[1].key).toBe("s1");
  });

  it("uses symbol and name when no watchlist label is set", () => {
    const [prepared] = prepareSeries(
      [
        {
          address: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
          pool: "pool",
          symbol: "PENGU",
          name: "Pudgy Penguins",
          points: [
            { time: 1, close: 1 },
            { time: 2, close: 2 },
          ],
        },
      ],
      {},
    );

    expect(prepared.label).toBe("$PENGU · Pudgy Pengui…");
    expect(prepared.addressShort).toBe("2zMM…uauv");
  });

  it("truncates long token names", () => {
    const [prepared] = prepareSeries(
      [
        {
          address: "mint",
          pool: "pool",
          symbol: "PENGU",
          name: "An Extremely Long Token Name",
          points: [
            { time: 1, close: 1 },
            { time: 2, close: 2 },
          ],
        },
      ],
      {},
    );

    expect(prepared.label).toBe("$PENGU · An Extremely…");
  });

  it("drops series outside the requested window", () => {
    const prepared = prepareSeries(
      [
        { address: "stale", pool: "p", points: [{ time: 1, close: 1 }] },
        {
          address: "fresh",
          pool: "p",
          points: [
            { time: 1_760_003_600, close: 1 },
            { time: 1_760_007_200, close: 2 },
          ],
        },
      ],
      {},
      24,
    );

    expect(prepared.map((item) => item.address)).toEqual(["fresh"]);
  });

  it("drops a one-point series instead of a flat line", () => {
    expect(
      prepareSeries(
        [{ address: "one", pool: "p", points: [{ time: 1, close: 2 }] }],
        {},
        24,
      ),
    ).toEqual([]);
  });

  it("drops series without a usable close", () => {
    expect(
      prepareSeries(
        [{ address: "empty", pool: "p", points: [{ time: 1, close: 0 }] }],
        {},
      ),
    ).toEqual([]);
  });
});

describe("chartExtent", () => {
  it("includes zero and pads the value range", () => {
    const extent = chartExtent(prepareSeries(SERIES, {}));

    expect(extent).not.toBeNull();
    expect(extent!.min).toBeLessThan(0);
    expect(extent!.max).toBeGreaterThan(50);
    expect(extent!.start).toBe(1);
    expect(extent!.end).toBe(2);
  });

  it("returns null without points", () => {
    expect(chartExtent([])).toBeNull();
  });
});

describe("clipPredictionLine", () => {
  it("clips an upward segment to the extent bounds", () => {
    const samples = clipPredictionLine({
      startTime: 0,
      endTime: 100,
      startPct: -20,
      endPct: 40,
      min: 0,
      max: 10,
    });

    expect(samples.length).toBeGreaterThan(1);
    for (const sample of samples) {
      expect(sample.pct).toBeGreaterThanOrEqual(-1e-9);
      expect(sample.pct).toBeLessThanOrEqual(10 + 1e-9);
    }
    expect(samples[0].pct).toBeCloseTo(0);
    expect(samples.at(-1)?.pct).toBeCloseTo(10);
    expect(samples[0].time).toBeCloseTo(100 / 3);
    expect(samples.at(-1)?.time).toBeCloseTo(50);
  });

  it("clips a downward segment to the extent bounds", () => {
    const samples = clipPredictionLine({
      startTime: 0,
      endTime: 100,
      startPct: 40,
      endPct: -20,
      min: 0,
      max: 10,
    });

    expect(samples.length).toBeGreaterThan(1);
    for (const sample of samples) {
      expect(sample.pct).toBeGreaterThanOrEqual(-1e-9);
      expect(sample.pct).toBeLessThanOrEqual(10 + 1e-9);
    }
    expect(samples[0].pct).toBeCloseTo(10);
    expect(samples.at(-1)?.pct).toBeCloseTo(0);
    expect(samples[0].time).toBeCloseTo(50);
    expect(samples.at(-1)?.time).toBeCloseTo(200 / 3);
  });

  it("drops segments outside the extent and keeps flat in-range segments", () => {
    expect(
      clipPredictionLine({
        startTime: 0,
        endTime: 100,
        startPct: 20,
        endPct: 30,
        min: 0,
        max: 10,
      }),
    ).toEqual([]);

    const flat = clipPredictionLine({
      startTime: 0,
      endTime: 100,
      startPct: 5,
      endPct: 5,
      min: 0,
      max: 10,
    });
    expect(flat.length).toBeGreaterThan(1);
    expect(flat.every((sample) => sample.pct === 5)).toBe(true);
  });
});

describe("buildChartData", () => {
  it("merges series onto a shared time axis", () => {
    expect(buildChartData(prepareSeries(SERIES, {}))).toEqual([
      { time: 1, s0: 0, s1: 0 },
      { time: 2, s0: 50, s1: -50 },
    ]);
  });

  it("carries step values across gaps", () => {
    const data = buildChartData(
      prepareSeries(
        [
          { address: "a", pool: "pa", points: [{ time: 1, close: 1 }, { time: 2, close: 2 }] },
          { address: "b", pool: "pb", points: [{ time: 2, close: 4 }, { time: 3, close: 8 }] },
        ],
        {},
        24,
      ),
    );

    expect(data).toEqual([
      { time: 1, s0: 0, s1: null },
      { time: 2, s0: 100, s1: 0 },
      { time: 3, s0: 100, s1: 100 },
    ]);
  });
});

describe("truncateText", () => {
  it("caps long text with an ellipsis", () => {
    expect(truncateText("Pudgy Penguins", 20)).toBe("Pudgy Penguins");
    expect(truncateText("An Extremely Long Token Name", 20)).toBe(
      "An Extremely Long To…",
    );
  });
});

describe("watchlistLabels", () => {
  it("keeps trimmed labels and omits empty ones", () => {
    expect(
      watchlistLabels([
        { address: "a", label: null },
        { address: "b", label: "  Bonk  " },
        { address: "c" },
      ]),
    ).toEqual({ b: "Bonk" });
  });
});

describe("cursorPoint", () => {
  it("reads the active time and first series value", () => {
    const prepared = prepareSeries(SERIES, {});
    const data = buildChartData(prepared);

    expect(cursorPoint(data, prepared, 1)).toEqual({ time: 2, value: 50 });
    expect(cursorPoint(data, prepared, null)).toBeNull();
  });
});
