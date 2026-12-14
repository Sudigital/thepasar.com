import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PriceChart } from "@/components/price-chart";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type {
  HistorySeries,
  Prediction,
  WatchRule,
} from "@/lib/types";

const SERIES: HistorySeries[] = [
  {
    address: "a",
    pool: "pool-a",
    points: [
      { time: 1_760_000_000, close: 2 },
      { time: 1_760_003_600, close: 3 },
    ],
  },
  {
    address: "b",
    pool: "pool-b",
    points: [
      { time: 1_760_000_000, close: 10 },
      { time: 1_760_003_600, close: 5 },
    ],
  },
];

describe("PriceChart", () => {
  it("draws dotted forecast lines and active manual prediction targets", () => {
    const points = Array.from({ length: 100 }, (_, index) => ({
      time: 1_760_000_000 + index * 3_600,
      close: 100 + Math.sin(index / 6) * 2 + index * 0.1,
      open: 100 + Math.sin(index / 6) * 2 + index * 0.1,
      high: 101 + Math.sin(index / 6) * 2 + index * 0.1,
      low: 99 + Math.sin(index / 6) * 2 + index * 0.1,
      volume: 1_000 + index,
    }));
    const longSeries: HistorySeries[] = [
      { address: "a", pool: "pool-a", points },
    ];
    const prediction: Prediction = {
      id: "prediction-1",
      address: "a",
      direction: "up",
      targetPrice: 105,
      horizonHours: 168,
      note: null,
      createdAt: new Date().toISOString(),
    };
    const { container } = render(
      <div style={{ height: 500 }}>
        <PriceChart
          series={longSeries}
          labels={{ a: "BONK" }}
          timeframe="1h"
          onTimeframeChange={vi.fn()}
          predictions={[prediction]}
        />
      </div>,
    );

    expect(screen.getByRole("button", { name: /forecast settings/i })).toBeInTheDocument();
    expect(container.querySelectorAll(".forecast-median")).toHaveLength(1);
    expect(container.querySelectorAll(".manual-target")).toHaveLength(1);
  });

  it("overlays one line per token with a legend", () => {
    const { container } = render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
        />
      </div>,
    );

    expect(screen.getByText("Watchlist chart")).toBeInTheDocument();
    expect(screen.getByText("BONK")).toBeInTheDocument();
    expect(screen.getByText("WIF")).toBeInTheDocument();
    expect(screen.queryByText(/BONK up 50\.00%/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Showing 2 of 2 tokens/)).not.toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Token performance · 5m candles",
    );
    expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(2);
    expect(screen.getAllByText(/Data by Coingecko API/i)).toHaveLength(1);
  });

  it("opens chart details from an overlay control", () => {
    const onInfoOpenChange = vi.fn();
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          infoOpen={false}
          onInfoOpenChange={onInfoOpenChange}
        />
      </div>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /open chart details/i }),
    );
    expect(onInfoOpenChange).toHaveBeenCalledWith(true);
  });

  it("shows a skeleton while chart data loads", () => {
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={[]}
          labels={{}}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          loading
        />
      </div>,
    );

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="skeleton"]')).not.toBeNull();
    expect(screen.getByText(/loading chart/i)).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("keeps the chart visible with a small refresh indicator", () => {
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          refreshing
        />
      </div>,
    );

    expect(screen.getByRole("img")).toBeInTheDocument();
    expect(screen.getAllByText(/updating/i).length).toBeGreaterThan(0);
    expect(document.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  it("adds the strategy as a light band over the watchlist lines", () => {
    const rule: WatchRule = {
      id: "rule-1",
      address: "a",
      conditions: { metric: "price", operator: "lt", value: 1.5 },
      intervalSecs: 300,
      telegramEnabled: true,
      active: true,
      monitorId: "monitor-1",
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    const { container } = render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          strategies={[rule]}
        />
      </div>,
    );

    expect(screen.getByRole("img")).toBeInTheDocument();
    expect(container.querySelectorAll(".recharts-area-area").length).toBeGreaterThan(
      0,
    );
    expect(
      screen.queryByRole("checkbox", { name: /toggle strategy band/i }),
    ).not.toBeInTheDocument();
  });

  it("names a saved strategy token that is not in the chart data", () => {
    const saved: SavedJsonStrategy = {
      id: "saved-1",
      name: "Saved strategy",
      addresses: ["missing"],
      config: {
        name: "Saved strategy",
        signals: ["ema_cross"],
        combineMode: "AND",
        filters: [],
      },
      intervalSecs: 300,
      telegramEnabled: true,
      results: [],
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          jsonStrategies={[saved]}
          infoOpen
          onInfoOpenChange={vi.fn()}
        />
      </div>,
    );

    expect(
      screen.getAllByText(/Saved JSON strategy on 1 token not in the chart data/i),
    ).toHaveLength(1);
  });

  it("shows the saved strategy notice in details without chart data", () => {
    const saved: SavedJsonStrategy = {
      id: "saved-1",
      name: "Saved strategy",
      addresses: ["missing"],
      config: {
        name: "Saved strategy",
        signals: ["ema_cross"],
        combineMode: "AND",
        filters: [],
      },
      intervalSecs: 300,
      telegramEnabled: true,
      results: [],
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={[]}
          labels={{}}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          jsonStrategies={[saved]}
          infoOpen
          onInfoOpenChange={vi.fn()}
        />
      </div>,
    );

    expect(
      screen.getByText(/Saved JSON strategy on 1 token not in the chart data/i),
    ).toBeInTheDocument();
  });

  it("labels a non-price strategy band with its metric", () => {
    const rule: WatchRule = {
      id: "rule-liquidity",
      address: "a",
      conditions: { metric: "liquidity_usd", operator: "lt", value: 50_000 },
      intervalSecs: 300,
      telegramEnabled: true,
      active: true,
      monitorId: "monitor-1",
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          strategies={[rule]}
          infoOpen
          onInfoOpenChange={vi.fn()}
        />
      </div>,
    );

    expect(
      screen.getByText(/liquidity drops below 50000/),
    ).toBeInTheDocument();
  });

  it("keeps the legend available after hiding the last token", () => {
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={[SERIES[0]]}
          labels={{ a: "BONK" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Toggle BONK" }));

    expect(screen.getByText(/no chart data/i)).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Toggle BONK" }),
    ).toBeInTheDocument();
  });

  it("hides a line when its legend checkbox is turned off", () => {
    const { container } = render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Toggle BONK" }));
    expect(container.querySelectorAll(".recharts-line-curve")).toHaveLength(1);
  });

  it("shows an empty state without series", () => {
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={[]}
          labels={{}}
          timeframe="1h"
          onTimeframeChange={vi.fn()}
        />
      </div>,
    );

    expect(screen.getByText(/no chart data/i)).toBeInTheDocument();
  });

  it("opens token insights from a legend chip", () => {
    const onSelectToken = vi.fn();
    render(
      <div style={{ height: 400 }}>
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          onSelectToken={onSelectToken}
        />
      </div>,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Open insights for BONK" }),
    );
    expect(onSelectToken).toHaveBeenCalledWith("a");

    fireEvent.click(screen.getByRole("checkbox", { name: "Toggle BONK" }));
    expect(onSelectToken).toHaveBeenCalledTimes(1);
  });
});
