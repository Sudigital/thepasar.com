import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PriceChart } from "@/components/price-chart";
import type { ForecastModelId } from "@/lib/prediction";
import type {
  ChartBriefInput,
  HistorySeries,
  Prediction,
  WatchRule,
} from "@/lib/types";

const FORECAST_PROPS = {
  forecastOn: true,
  forecastModel: "monte_carlo_gbm" as const,
  forecastHorizon: 12,
  onForecastOnChange: vi.fn(),
  onForecastModelChange: vi.fn(),
  onForecastHorizonChange: vi.fn(),
};

function TestPriceChart(
  props: Omit<ComponentProps<typeof PriceChart>, keyof typeof FORECAST_PROPS>,
) {
  return <PriceChart {...FORECAST_PROPS} {...props} />;
}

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
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("uses the stable token color map in the bottom legend", () => {
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          colors={{ a: 3, b: 0 }}
        />
      </div>,
    );

    const bonk = screen.getByRole("checkbox", { name: /toggle BONK/i });
    const wif = screen.getByRole("checkbox", { name: /toggle WIF/i });
    expect(bonk.style.backgroundColor).toBe("var(--chart-4)");
    expect(wif.style.backgroundColor).toBe("var(--chart-1)");
    const bonkCard = bonk.closest(".token-tint");
    expect(bonkCard).not.toBeNull();
    expect((bonkCard as HTMLElement).style.getPropertyValue("--token-color")).toBe(
      "var(--chart-4)",
    );
  });

  it("shows the API quote change in the legend instead of the stream change", () => {
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={[
            {
              ...SERIES[0],
              price_usd: 2,
              change_24h: -1.03,
            },
          ]}
          labels={{ a: "BONK" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          livePrices={{
            a: {
              price: 2,
              change24h: -0.52,
              reserveUsd: null,
              updatedAt: 1,
            },
          }}
        />
      </div>,
    );

    expect(screen.getByText("-1.03%")).toBeInTheDocument();
    expect(screen.queryByText("-0.52%")).not.toBeInTheDocument();
  });

  it("opens the forecast explanation when the model changes", async () => {
    function ControlledChart() {
      const [model, setModel] =
        useState<ForecastModelId>("monte_carlo_gbm");
      return (
        <PriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          forecastOn
          forecastModel={model}
          forecastHorizon={12}
          onForecastOnChange={vi.fn()}
          onForecastModelChange={setModel}
          onForecastHorizonChange={vi.fn()}
        />
      );
    }

    render(
      <div style={{ height: 400 }}>
        <ControlledChart />
      </div>,
    );

    const trigger = screen.getByRole("button", {
      name: /forecast settings/i,
    });
    fireEvent.pointerDown(trigger);
    fireEvent.click(trigger);
    fireEvent.click(
      await screen.findByRole("menuitemradio", {
        name: /ATR volatility cone/i,
      }),
    );

    expect(
      await screen.findByText("Forecast and prediction guide"),
    ).toBeInTheDocument();
    expect(screen.getByText(/ATR volatility cone/)).toBeInTheDocument();
  });

  it("draws forecast lines and prediction entry/outcome markers", () => {
    const now = Math.floor(Date.now() / 1_000);
    const points = Array.from({ length: 100 }, (_, index) => ({
      time: now - (99 - index) * 3_600,
      close: 100 + Math.sin(index / 6) * 2 + index * 0.1,
      open: 100 + Math.sin(index / 6) * 2 + index * 0.1,
      high: 101 + Math.sin(index / 6) * 2 + index * 0.1,
      low: 99 + Math.sin(index / 6) * 2 + index * 0.1,
      volume: 1_000 + index,
    }));
    const longSeries: HistorySeries[] = [
      { address: "a", pool: "pool-a", points },
    ];
    const entry = points[50];
    const prediction: Prediction = {
      id: "prediction-1",
      address: "a",
      direction: "up",
      targetPrice: entry.close * 1.01,
      entryPrice: entry.close,
      entryAt: new Date(entry.time * 1_000).toISOString(),
      horizonHours: 24,
      note: null,
      createdAt: new Date(entry.time * 1_000).toISOString(),
    };
    const offRange = points[70];
    const farPrediction: Prediction = {
      id: "prediction-2",
      address: "a",
      direction: "up",
      targetPrice: offRange.close * 2,
      entryPrice: offRange.close,
      entryAt: new Date(offRange.time * 1_000).toISOString(),
      horizonHours: 24,
      note: null,
      createdAt: new Date(offRange.time * 1_000).toISOString(),
    };
    const { container } = render(
      <div style={{ height: 500 }}>
        <TestPriceChart
          series={longSeries}
          labels={{ a: "BONK" }}
          timeframe="1h"
          onTimeframeChange={vi.fn()}
          predictions={[prediction, farPrediction]}
        />
      </div>,
    );

    expect(screen.getByRole("button", { name: /forecast settings/i })).toBeInTheDocument();
    expect(container.querySelectorAll(".forecast-median")).toHaveLength(1);
    expect(container.querySelectorAll(".prediction-entry")).toHaveLength(2);
    expect(container.querySelectorAll(".prediction-target")).toHaveLength(1);
    expect(container.querySelectorAll(".prediction-outcome")).toHaveLength(2);
    expect(
      container.querySelectorAll('.prediction-outcome circle[fill="none"]'),
    ).toHaveLength(1);
    expect(container.querySelectorAll(".prediction-call")).toHaveLength(2);
  });

  it("draws an off-range Hit call line clipped to the chart", () => {
    const now = Math.floor(Date.now() / 1_000);
    const points = Array.from({ length: 100 }, (_, index) => {
      const close = 100 + Math.sin(index / 6) * 0.5;
      return {
        time: now - (99 - index) * 3_600,
        close,
        open: close,
        high: index === 60 ? 160 : close + 0.5,
        low: close - 0.5,
        volume: 1,
      };
    });
    const entry = points[50];
    const prediction: Prediction = {
      id: "prediction-hit",
      address: "a",
      direction: "up",
      targetPrice: 150,
      entryPrice: entry.close,
      entryAt: new Date(entry.time * 1_000).toISOString(),
      horizonHours: 24,
      note: null,
      createdAt: new Date(entry.time * 1_000).toISOString(),
    };
    const { container } = render(
      <div style={{ height: 500 }}>
        <TestPriceChart
          series={[{ address: "a", pool: "pool-a", points }]}
          labels={{ a: "BONK" }}
          timeframe="1h"
          onTimeframeChange={vi.fn()}
          predictions={[prediction]}
        />
      </div>,
    );

    expect(container.querySelectorAll(".prediction-call")).toHaveLength(1);
    expect(
      container.querySelector(".prediction-call path")?.getAttribute("d") ?? "",
    ).toMatch(/L/);
  });

  it("overlays one line per token with a legend", () => {
    const { container } = render(
      <div style={{ height: 400 }}>
        <TestPriceChart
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

  it("reserves sidebar space when chart details are open", () => {
    const { container } = render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          infoOpen
        />
      </div>,
    );

    expect(
      container.querySelector('[class*="sm:mr-[28rem]"]'),
    ).not.toBeNull();
    expect(
      screen.queryByRole("button", { name: /^Close$/i }),
    ).toBeNull();
  });

  it("keeps prediction status Hit when the chart timeframe window changes", async () => {
    const now = Math.floor(Date.now() / 1_000);
    const created = now - 3 * 86_400;
    const prediction: Prediction = {
      id: "prediction-old-hit",
      address: "a",
      direction: "up",
      targetPrice: 110,
      entryPrice: 100,
      entryAt: new Date(created * 1_000).toISOString(),
      horizonHours: 168,
      note: null,
      createdAt: new Date(created * 1_000).toISOString(),
    };
    const predictionHistory: HistorySeries[] = [
      {
        address: "a",
        pool: "pool-a",
        points: [
          {
            time: created + 3_600,
            close: 103,
            open: 102,
            high: 112,
            low: 101,
            volume: 1,
          },
          {
            time: now - 3_600,
            close: 105,
            open: 105,
            high: 106,
            low: 104,
            volume: 1,
          },
        ],
      },
    ];
    const chartWindow = (start: number): HistorySeries[] => [
      {
        address: "a",
        pool: "pool-a",
        points: [
          {
            time: start,
            close: 105,
            open: 105,
            high: 106,
            low: 104,
            volume: 1,
          },
          {
            time: now,
            close: 105,
            open: 105,
            high: 106,
            low: 104,
            volume: 1,
          },
        ],
      },
    ];
    const inputs: ChartBriefInput[] = [];
    const loadBrief = vi.fn(async (input: ChartBriefInput) => {
      inputs.push(input);
      return { source: "local" as const, generatedAt: 1, messages: [] };
    });
    const props = {
      labels: { a: "BONK" },
      onTimeframeChange: vi.fn(),
      predictions: [prediction],
      predictionHistory,
      infoOpen: true,
      loadBrief,
    };
    const { rerender } = render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          {...props}
          series={chartWindow(now - 5 * 3_600)}
          timeframe="5m"
        />
      </div>,
    );

    await waitFor(() => expect(inputs.length).toBeGreaterThan(0));
    expect(inputs.at(-1)?.tokens[0].prediction?.status).toBe("Hit");

    rerender(
      <div style={{ height: 400 }}>
        <TestPriceChart
          {...props}
          series={chartWindow(now - 48 * 3_600)}
          timeframe="1d"
        />
      </div>,
    );

    await waitFor(() => expect(inputs.length).toBeGreaterThan(1));
    expect(inputs.at(-1)?.tokens[0].prediction?.status).toBe("Hit");
  });

  it("does not load the brief while details are closed", async () => {
    const loadBrief = vi
      .fn()
      .mockResolvedValue({ source: "ai", generatedAt: 1, messages: [] });
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          infoOpen={false}
          onInfoOpenChange={vi.fn()}
          loadBrief={loadBrief}
        />
      </div>,
    );

    await Promise.resolve();
    expect(loadBrief).not.toHaveBeenCalled();
  });

  it("loads the AI chat brief when details are open", async () => {
    const loadBrief = vi.fn().mockResolvedValue({
      source: "ai",
      generatedAt: 1,
      messages: [
        {
          id: "brief-1",
          role: "assistant",
          stance: "watch",
          tokenAddress: "a",
          title: "BONK chart brief",
          body: "Evidence line",
          actions: [],
        },
      ],
    });
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          infoOpen
          onInfoOpenChange={vi.fn()}
          loadBrief={loadBrief}
        />
      </div>,
    );

    expect(await screen.findByText("BONK chart brief")).toBeInTheDocument();
    expect(screen.getAllByText("Chart brief").length).toBeGreaterThan(0);
    expect(screen.queryByText("AI chart chat")).not.toBeInTheDocument();
    expect(loadBrief).toHaveBeenCalled();
  });

  it("does not append live tick messages over time", async () => {
    vi.useFakeTimers();
    try {
      render(
        <div style={{ height: 400 }}>
          <TestPriceChart
            series={SERIES}
            labels={{ a: "BONK", b: "WIF" }}
            timeframe="5m"
            onTimeframeChange={vi.fn()}
            infoOpen
            onInfoOpenChange={vi.fn()}
          />
        </div>,
      );

      await act(async () => {
        vi.advanceTimersByTime(25_000);
      });

      expect(screen.queryByText("Live tick")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back to the local brief when the brief request fails", async () => {
    const loadBrief = vi.fn().mockRejectedValue(new Error("offline"));
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          infoOpen
          onInfoOpenChange={vi.fn()}
          loadBrief={loadBrief}
        />
      </div>,
    );

    expect(await screen.findByText("Local chart summary")).toBeInTheDocument();
    expect(screen.getByText("Local")).toBeInTheDocument();
  });

  it("closes the chart brief from the chat header on narrow screens", async () => {
    const onInfoOpenChange = vi.fn();
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          infoOpen
          onInfoOpenChange={onInfoOpenChange}
        />
      </div>,
    );

    const close = screen.getByRole("button", { name: "Close chart brief" });
    expect(close.className).toContain("sm:hidden");
    expect(close.parentElement?.className).toContain("flex-wrap");
    expect(close.parentElement?.parentElement?.className).toContain(
      "flex-wrap",
    );
    expect(screen.getByText("Mode").className).toContain("hidden");
    fireEvent.click(close);
    expect(onInfoOpenChange).toHaveBeenCalledWith(false);
  });

  it("opens chart details from an overlay control", () => {
    const onInfoOpenChange = vi.fn();
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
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
        <TestPriceChart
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
        <TestPriceChart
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

  it("adds the strategy as dashed edge lines without an area fill", () => {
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
        <TestPriceChart
          series={SERIES}
          labels={{ a: "BONK", b: "WIF" }}
          timeframe="5m"
          onTimeframeChange={vi.fn()}
          strategies={[rule]}
        />
      </div>,
    );

    expect(screen.getByRole("img")).toBeInTheDocument();
    expect(container.querySelectorAll(".recharts-area-area")).toHaveLength(0);
    expect(
      container.querySelectorAll(".recharts-line-curve").length,
    ).toBeGreaterThan(2);
    expect(
      screen.queryByRole("checkbox", { name: /toggle strategy band/i }),
    ).not.toBeInTheDocument();
  });

  it("keeps the legend available after hiding the last token", () => {
    render(
      <div style={{ height: 400 }}>
        <TestPriceChart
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
        <TestPriceChart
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
        <TestPriceChart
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
        <TestPriceChart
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
