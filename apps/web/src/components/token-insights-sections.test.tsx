import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  friendlySectionError,
  SafetyTab,
  Summary,
} from "@/components/token-insights-sections";
import type { TokenInsight } from "@/lib/types";

describe("friendlySectionError", () => {
  it("turns upstream HTTP failures into readable one-liners", () => {
    expect(
      friendlySectionError(
        'CoinGecko returned HTTP 404: {"status":{"error_code":404,"error_message":"Not found"}}',
      ),
    ).toBe("CoinGecko has no data for this section for this token.");
    expect(friendlySectionError("CoinGecko returned HTTP 429: slow down")).toBe(
      "CoinGecko rate limit reached. Try again shortly.",
    );
    expect(friendlySectionError("CoinGecko returned HTTP 503: down")).toBe(
      "CoinGecko data is temporarily unavailable (HTTP 503).",
    );
  });

  it("tints the summary card with the token color", () => {
    const insight: TokenInsight = {
      address: "So11111111111111111111111111111111111111112",
      timeframe: "1h",
      window: "h1",
      token: {
        address: "So11111111111111111111111111111111111111112",
        name: "Wrapped SOL",
        symbol: "SOL",
        image: null,
        description: null,
        categories: [],
        websites: [],
        twitter: null,
        telegram: null,
        gt_verified: false,
        coingecko_coin_id: null,
        gt_score_details: {},
      },
      market: null,
      safety: null,
      holders: null,
      pools: [],
      traders: [],
      trades: [],
      rwa: null,
      news: [],
      market_context: null,
      errors: {},
      receipts: {},
      fetched_at: 1_760_000_000,
    };

    const { container } = render(
      <Summary data={insight} accent="var(--chart-2)" />,
    );
    const card = container.querySelector('[data-slot="card"]');
    expect(card).toHaveClass("token-tint");
    expect((card as HTMLElement).style.getPropertyValue("--token-color")).toBe(
      "var(--chart-2)",
    );
  });

  it("keeps non-upstream messages unchanged", () => {
    expect(friendlySectionError("Market context is unavailable.")).toBe(
      "Market context is unavailable.",
    );
  });

  it("renders the verdict margin card, proof export, and linked alert evidence", () => {
    const insight: TokenInsight = {
      address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
      timeframe: "1h",
      window: "h1",
      token: null,
      market: null,
      safety: {
        verdict: "caution",
        reasons: ["Top 10 holder concentration excluding LP is high."],
        passed: ["Mint authority is renounced."],
        evidence: {
          address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
          name: "Bonk",
          symbol: "Bonk",
          price_usd: 0.0000019,
          top10_holder_pct: 40.36,
          security_checked: true,
          observed_at: 1_760_000_000,
        },
        evidence_hash: "a".repeat(64),
        computed_by: "ThePasar",
        data_by: "Coingecko API",
        margins: [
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
            worsening: null,
            summary:
              "Top 10 holder concentration excluding LP is high.",
          },
        ],
      },
      holders: null,
      pools: [],
      traders: [],
      trades: [],
      rwa: null,
      news: [],
      market_context: null,
      errors: {},
      receipts: {
        safety: {
          endpoint: "/onchain/networks/solana/tokens/{address}/info",
          fetched_at: 1_760_000_000,
        },
      },
      fetched_at: 1_760_000_000,
    };

    const alertHash = "b".repeat(64);
    render(<SafetyTab data={insight} alertEvidenceHash={alertHash} />);

    expect(screen.getByText("Linked alert evidence")).toBeInTheDocument();
    expect(screen.getByText(alertHash)).toBeInTheDocument();
    expect(screen.getByText(/Live scan evidence/)).toBeInTheDocument();
    expect(screen.getByText("a".repeat(64))).toBeInTheDocument();
    expect(screen.getByText("What flips this verdict")).toBeInTheDocument();
    expect(
      screen.getByText(/Top 10 needs to fall 0\.4 pts to 40\.0%/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /copy evidence proof/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /download json/i }),
    ).toBeInTheDocument();
  });
});
