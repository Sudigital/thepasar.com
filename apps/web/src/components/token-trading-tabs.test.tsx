import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  TokenPredictionTab,
  TokenStrategyTab,
} from "@/components/token-trading-tabs";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type { HistoryPoint, Prediction, WatchRule } from "@/lib/types";

const ADDRESS = "mint";
const OTHER = "other";

const RULE: WatchRule = {
  id: "rule-1",
  address: ADDRESS,
  conditions: { metric: "price", operator: "lt", value: 0.5 },
  intervalSecs: 300,
  telegramEnabled: true,
  active: true,
  monitorId: "monitor-1",
  createdAt: "2026-12-13T00:00:00.000Z",
};

const STRATEGY: SavedJsonStrategy = {
  id: "strategy-1",
  name: "Momentum",
  addresses: [ADDRESS],
  config: {
    name: "Momentum",
    signals: ["triple_ema", "psar_flip"],
    combineMode: "AND",
    filters: ["min_liquidity"],
  },
  intervalSecs: 300,
  telegramEnabled: true,
  results: [
    {
      address: ADDRESS,
      netReturnPct: 12.4,
      winRatePct: 57.1,
      totalTrades: 7,
    },
  ],
  createdAt: "2026-12-13T00:00:00.000Z",
};

const PREDICTION: Prediction = {
  id: "prediction-1",
  address: ADDRESS,
  direction: "up",
  targetPrice: 0.6,
  horizonHours: 168,
  note: "Breakout",
  createdAt: "2026-12-13T00:00:00.000Z",
};

function points(): HistoryPoint[] {
  const start = Date.parse(PREDICTION.createdAt) / 1_000;
  return Array.from({ length: 100 }, (_, index) => {
    const close = 0.4 + Math.sin(index / 7) * 0.02 + index * 0.0002;
    return {
      time: start + index * 3_600,
      close,
      open: close,
      high: index === 10 ? 0.7 : close * 1.01,
      low: close * 0.99,
      volume: 1_000 + index,
    };
  });
}

describe("TokenStrategyTab", () => {
  it("lists this token's rule and modular strategy", () => {
    render(
      <TokenStrategyTab
        address={ADDRESS}
        rules={[
          RULE,
          { ...RULE, id: "rule-other", address: OTHER },
        ]}
        strategies={[
          STRATEGY,
          { ...STRATEGY, id: "strategy-other", addresses: [OTHER] },
        ]}
        prices={{ [ADDRESS]: 0.45 }}
        pending={false}
        onAdd={vi.fn()}
        onEdit={vi.fn()}
        onStop={vi.fn()}
        onDeleteStrategy={vi.fn()}
      />,
    );

    expect(screen.getByText(/drops below 0.5 price/)).toBeInTheDocument();
    expect(screen.getByText("Momentum")).toBeInTheDocument();
    expect(screen.getByText("Triple EMA ribbon")).toBeInTheDocument();
    expect(screen.getByText("Min liquidity")).toBeInTheDocument();
    expect(screen.getByText(/\+12\.40%/)).toBeInTheDocument();
    expect(screen.queryByText("rule-other")).not.toBeInTheDocument();
  });

  it("hides mutation controls when callbacks are omitted", () => {
    render(
      <TokenStrategyTab
        address={ADDRESS}
        rules={[RULE]}
        strategies={[STRATEGY]}
        prices={{}}
        pending={false}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Add strategy" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("wires add, edit, stop, and delete", () => {
    const onAdd = vi.fn();
    const onEdit = vi.fn();
    const onStop = vi.fn();
    const onDeleteStrategy = vi.fn();
    render(
      <TokenStrategyTab
        address={ADDRESS}
        rules={[RULE]}
        strategies={[STRATEGY]}
        prices={{}}
        pending={false}
        onAdd={onAdd}
        onEdit={onEdit}
        onStop={onStop}
        onDeleteStrategy={onDeleteStrategy}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add strategy" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(onAdd).toHaveBeenCalledOnce();
    expect(onEdit).toHaveBeenCalledWith(RULE);
    expect(onStop).toHaveBeenCalledWith(RULE.id);
    expect(onDeleteStrategy).toHaveBeenCalledWith(STRATEGY.id);
  });

  it("shows empty states for a token without rules or strategies", () => {
    render(
      <TokenStrategyTab
        address={ADDRESS}
        rules={[]}
        strategies={[]}
        prices={{}}
        pending={false}
        onAdd={vi.fn()}
        onEdit={vi.fn()}
        onStop={vi.fn()}
        onDeleteStrategy={vi.fn()}
      />,
    );

    expect(screen.getByText(/no threshold rule/i)).toBeInTheDocument();
    expect(screen.getByText(/no modular strategy/i)).toBeInTheDocument();
  });
});

describe("TokenPredictionTab", () => {
  it("shows the chart forecast and the token's manual calls", () => {
    render(
      <TokenPredictionTab
        address={ADDRESS}
        predictions={[PREDICTION, { ...PREDICTION, id: "other", address: OTHER }]}
        prices={{ [ADDRESS]: 0.6 }}
        points={points()}
        intervalSecs={3_600}
        forecastOn
        forecastModel="monte_carlo_gbm"
        forecastHorizon={12}
        pending={false}
        onAdd={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText(/Monte Carlo GBM/)).toBeInTheDocument();
    expect(screen.getByText(/next candle/)).toBeInTheDocument();
    expect(screen.getByText("Hit")).toBeInTheDocument();
    expect(screen.getByText("Breakout")).toBeInTheDocument();
  });

  it("hides mutation controls when callbacks are omitted", () => {
    render(
      <TokenPredictionTab
        address={ADDRESS}
        predictions={[PREDICTION]}
        prices={{ [ADDRESS]: 0.6 }}
        points={points()}
        intervalSecs={3_600}
        forecastOn={false}
        forecastModel="monte_carlo_gbm"
        forecastHorizon={12}
        pending={false}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Add prediction" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("marks a wick hit in the token prediction list after price falls back", () => {
    const created = Date.parse(PREDICTION.createdAt) / 1_000;
    const hitPoints: HistoryPoint[] = [
      {
        time: created + 3_600,
        close: 0.45,
        open: 0.45,
        high: 0.65,
        low: 0.44,
        volume: 1,
      },
      {
        time: created + 7_200,
        close: 0.45,
        open: 0.45,
        high: 0.46,
        low: 0.44,
        volume: 1,
      },
    ];
    render(
      <TokenPredictionTab
        address={ADDRESS}
        predictions={[PREDICTION]}
        prices={{ [ADDRESS]: 0.45 }}
        points={hitPoints}
        intervalSecs={3_600}
        forecastOn={false}
        forecastModel="monte_carlo_gbm"
        forecastHorizon={12}
        pending={false}
        onAdd={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("Hit")).toBeInTheDocument();
  });

  it("keeps a prediction Hit when the chart timeframe window changes", () => {
    const created = Math.floor(Date.now() / 1_000) - 2 * 3_600;
    const prediction: Prediction = {
      ...PREDICTION,
      createdAt: new Date(created * 1_000).toISOString(),
    };
    const hitPoints: HistoryPoint[] = [
      {
        time: created + 1_800,
        close: 0.45,
        open: 0.45,
        high: 0.65,
        low: 0.44,
        volume: 1,
      },
    ];
    const chartWindow = (offset: number): HistoryPoint[] => [
      {
        time: created + offset,
        close: 0.45,
        open: 0.45,
        high: 0.46,
        low: 0.44,
        volume: 1,
      },
      {
        time: Math.floor(Date.now() / 1_000),
        close: 0.45,
        open: 0.45,
        high: 0.46,
        low: 0.44,
        volume: 1,
      },
    ];
    const props = {
      address: ADDRESS,
      predictions: [prediction],
      prices: { [ADDRESS]: 0.45 },
      predictionPoints: hitPoints,
      intervalSecs: 3_600,
      forecastOn: false,
      forecastModel: "monte_carlo_gbm" as const,
      forecastHorizon: 12,
      pending: false,
      onAdd: vi.fn(),
      onDelete: vi.fn(),
    };
    const { rerender } = render(
      <TokenPredictionTab {...props} points={chartWindow(3_600)} />,
    );

    expect(screen.getByText("Hit")).toBeInTheDocument();

    rerender(<TokenPredictionTab {...props} points={chartWindow(7_200)} />);

    expect(screen.getByText("Hit")).toBeInTheDocument();
  });

  it("wires add and delete", () => {
    const onAdd = vi.fn();
    const onDelete = vi.fn();
    render(
      <TokenPredictionTab
        address={ADDRESS}
        predictions={[PREDICTION]}
        prices={{}}
        points={[]}
        intervalSecs={3_600}
        forecastOn={false}
        forecastModel="monte_carlo_gbm"
        forecastHorizon={12}
        pending={false}
        onAdd={onAdd}
        onDelete={onDelete}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add prediction" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(onAdd).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledWith(PREDICTION.id);
  });

  it("shows the signal card with mapped actions", () => {
    const onAdd = vi.fn();
    render(
      <TokenStrategyTab
        address={ADDRESS}
        rules={[RULE]}
        strategies={[STRATEGY]}
        prices={{}}
        pending={false}
        onAdd={onAdd}
        onEdit={vi.fn()}
        onStop={vi.fn()}
        onDeleteStrategy={vi.fn()}
        onAddPrediction={vi.fn()}
        signal={{
          score: 78,
          action: "Buy",
          conviction: "high",
          reasons: ["Strategy +12.40% net"],
          bullishDrivers: 3,
          bearishDrivers: 0,
        }}
      />,
    );

    expect(screen.getByText("Buy")).toBeInTheDocument();
    expect(screen.getByText("78")).toBeInTheDocument();
    expect(screen.getByText("high conviction")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add rule" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("shows the off state and empty prediction state", () => {
    render(
      <TokenPredictionTab
        address={ADDRESS}
        predictions={[]}
        prices={{}}
        points={[]}
        intervalSecs={3_600}
        forecastOn={false}
        forecastModel="monte_carlo_gbm"
        forecastHorizon={12}
        pending={false}
        onAdd={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText(/forecast overlay is off/i)).toBeInTheDocument();
    expect(screen.getByText(/no prediction for this token/i)).toBeInTheDocument();
  });
});
