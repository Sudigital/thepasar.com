import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ScanCard } from "@/components/scan-card";
import type { ScanResult } from "@/lib/types";

const RESULT: ScanResult = {
  verdict: "caution",
  reasons: ["The honeypot status is unknown.", "Top 10 holder concentration is high."],
  evidence: {
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "Bonk",
    price_usd: 0.0000019,
    change_24h: 1.2,
    liquidity_usd: 666_573,
    top10_holder_pct: 40.36,
    security_checked: true,
    observed_at: 1_760_000_000,
  },
  evidence_hash: "a".repeat(64),
  computed_by: "ThePasar",
  data_by: "Coingecko API",
};

describe("ScanCard", () => {
  it("renders the verdict, reasons, and attribution", () => {
    render(<ScanCard result={RESULT} />);

    expect(screen.getByText("Caution")).toBeInTheDocument();
    expect(screen.getByText(/honeypot status is unknown/i)).toBeInTheDocument();
    expect(screen.getByText(/Data by Coingecko API/)).toBeInTheDocument();
    expect(screen.getByText(/not Coingecko's/)).toBeInTheDocument();
  });

  it("offers a watch action", () => {
    const onWatch = vi.fn();
    render(<ScanCard result={RESULT} onWatch={onWatch} />);

    fireEvent.click(screen.getByRole("button", { name: /watch this token/i }));
    expect(onWatch).toHaveBeenCalledTimes(1);
  });
});
