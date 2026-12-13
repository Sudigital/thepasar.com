import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StrategyChart } from "@/components/strategy-chart";

describe("StrategyChart", () => {
  it("renders a price line wrapped by an upper/lower band", () => {
    render(
      <div style={{ height: 300 }}>
        <StrategyChart
          points={[
            { time: 1_760_000_000, close: 1 },
            { time: 1_760_003_600, close: 2 },
          ]}
          loading={false}
          error={null}
          threshold={1.5}
          operator="lt"
          metric="price"
        />
      </div>,
    );

    expect(
      screen.getByRole("img", { name: /strategy price band chart/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/±2% envelope/i)).toBeInTheDocument();
    expect(screen.getByText(/trigger below/i)).toBeInTheDocument();
  });

  it("does not force the axis to an out-of-range threshold", () => {
    render(
      <div style={{ height: 300 }}>
        <StrategyChart
          points={[
            { time: 1_760_000_000, close: 20 },
            { time: 1_760_003_600, close: 40 },
          ]}
          loading={false}
          error={null}
          threshold={1}
          operator="lt"
          metric="price"
        />
      </div>,
    );

    expect(screen.getByText(/below the 24h range/i)).toBeInTheDocument();
  });

  it("shows loading before the chart", () => {
    render(
      <StrategyChart
        points={[]}
        loading
        error={null}
        threshold={null}
        operator="lt"
        metric="price"
      />,
    );

    expect(screen.getByText(/loading price/i)).toBeInTheDocument();
  });
});
