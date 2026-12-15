import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SafetyMarginCard } from "@/components/safety-margin";
import type { SafetyMargin } from "@/lib/types";

const MARGINS: SafetyMargin[] = [
  {
    metric: "top10",
    label: "Top 10",
    value: 40.36,
    unit: "pct",
    band: "caution",
    improving: {
      threshold: 40,
      next_verdict: "looks_ok",
      distance: 0.36,
      summary:
        "Top 10 needs to fall 0.4 pts to 40.0% or below to clear Caution.",
    },
    worsening: {
      threshold: 60,
      next_verdict: "avoid",
      distance: 19.64,
      summary: "Top 10 has 19.6 pts headroom before Avoid at 60.0%.",
    },
    summary: "Top 10 holder concentration excluding LP is high.",
    required_action: null,
  },
  {
    metric: "liquidity",
    label: "Liquidity",
    value: 500_000,
    unit: "usd",
    band: "ok",
    improving: null,
    worsening: {
      threshold: 250_000,
      next_verdict: "caution",
      distance: 250_000,
      summary: "Liquidity has $250k headroom before Caution at $250k.",
    },
    summary: "Liquidity is comfortable.",
  },
  {
    metric: "mint_authority",
    label: "Mint authority",
    value: null,
    unit: "status",
    band: "avoid",
    improving: null,
    worsening: null,
    summary: "Mint authority is live.",
    required_action:
      "Revoke the mint authority before treating this token as safe.",
  },
];

describe("SafetyMarginCard", () => {
  it("renders each margin with value, tone, and both boundary summaries", () => {
    render(<SafetyMarginCard margins={MARGINS} />);

    expect(screen.getByText("What flips this verdict")).toBeInTheDocument();
    expect(screen.getByText("Top 10")).toBeInTheDocument();
    expect(screen.getByText("40.4%")).toBeInTheDocument();
    expect(screen.getByText(/fall 0\.4 pts to 40\.0%/i)).toBeInTheDocument();
    expect(
      screen.getByText(/19\.6 pts headroom before Avoid/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Caution")).toBeInTheDocument();

    expect(screen.getByText("Liquidity")).toBeInTheDocument();
    expect(screen.getByText("$500K")).toBeInTheDocument();
    expect(
      screen.getByText(/\$250k headroom before Caution/i),
    ).toBeInTheDocument();

    expect(screen.getByText("Mint authority")).toBeInTheDocument();
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Revoke the mint authority before treating this token as safe/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Thresholds are ThePasar rules/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Data by Coingecko API/i)).toBeInTheDocument();
  });

  it("shows recovery distance for an Avoid margin", () => {
    render(
      <SafetyMarginCard
        margins={[
          {
            metric: "top10",
            label: "Top 10",
            value: 87.88,
            unit: "pct",
            band: "avoid",
            improving: {
              threshold: 60,
              next_verdict: "caution",
              distance: 27.88,
              summary:
                "Top 10 needs to fall 27.9 pts to 60.0% or below to clear Avoid.",
            },
            worsening: null,
            summary: "Top 10 holder concentration is above Avoid.",
          },
        ]}
      />,
    );

    expect(screen.getByText("87.9%")).toBeInTheDocument();
    expect(screen.getByText("Avoid")).toBeInTheDocument();
    expect(
      screen.getByText(/fall 27\.9 pts to 60\.0% or below to clear Avoid/i),
    ).toBeInTheDocument();
  });

  it("handles an empty margin list", () => {
    render(<SafetyMarginCard margins={[]} />);
    expect(
      screen.getByText(/Verdict margins are unavailable for this scan/i),
    ).toBeInTheDocument();
  });
});
