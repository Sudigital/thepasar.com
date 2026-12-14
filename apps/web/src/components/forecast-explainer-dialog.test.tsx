import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ForecastExplainerDialog } from "@/components/forecast-explainer-dialog";

describe("ForecastExplainerDialog", () => {
  it("explains forecast vs prediction and the marker legend", () => {
    render(
      <ForecastExplainerDialog
        open
        model="monte_carlo_gbm"
        horizon={12}
        dismissed={false}
        onOpenChange={vi.fn()}
        onDontShowAgainChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Forecast and prediction guide")).toBeInTheDocument();
    expect(
      screen.getByText(/model-computed range from historical candles/),
    ).toBeInTheDocument();
    expect(screen.getByText(/saved call:/)).toBeInTheDocument();
    expect(screen.getByText(/P50 is the dotted median/)).toBeInTheDocument();
    expect(screen.getByText(/HIT/)).toBeInTheDocument();
    expect(screen.getByText(/MISSED/)).toBeInTheDocument();
    expect(screen.getByText(/OPEN/)).toBeInTheDocument();
  });

  it("persists the opt-out when dismissed", () => {
    const onOpenChange = vi.fn();
    const onDontShowAgainChange = vi.fn();
    render(
      <ForecastExplainerDialog
        open
        model="atr_volatility_cone"
        horizon={24}
        dismissed={false}
        onOpenChange={onOpenChange}
        onDontShowAgainChange={onDontShowAgainChange}
      />,
    );

    fireEvent.click(screen.getByLabelText(/Don't show this again/));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(onDontShowAgainChange).toHaveBeenCalledWith(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
