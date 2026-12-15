import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScanCard } from "@/components/scan-card";
import type { ScanResult } from "@/lib/types";

const RESULT: ScanResult = {
  verdict: "caution",
  reasons: ["Top 10 holder concentration excluding LP is high."],
  passed: [
    "Mint authority is renounced.",
    "Freeze authority is renounced.",
    "GT score is 59.",
    "Developer holds 0.0%.",
  ],
  evidence: {
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "Bonk",
    price_usd: 0.0000019,
    change_24h: 1.2,
    liquidity_usd: 666_573,
    top10_holder_pct: 40.36,
    developer_holding_pct: 0,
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
    expect(
      screen.getByText(/Top 10 holder concentration excluding LP is high/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Passed checks")).toBeInTheDocument();
    expect(screen.getByText(/Mint authority is renounced/i)).toBeInTheDocument();
    expect(screen.getByText(/Developer holds 0.0%/i)).toBeInTheDocument();
    expect(screen.getByText(/Data by Coingecko API/)).toBeInTheDocument();
    expect(screen.getByText(/not Coingecko's/)).toBeInTheDocument();
  });

  it("offers a watch action", () => {
    const onWatch = vi.fn();
    render(<ScanCard result={RESULT} onWatch={onWatch} />);

    fireEvent.click(screen.getByRole("button", { name: /watch this token/i }));
    expect(onWatch).toHaveBeenCalledTimes(1);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("copies the evidence proof and confirms it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ScanCard
        result={RESULT}
        receipts={{
          safety: {
            endpoint: "/onchain/networks/solana/tokens/{address}/info",
            fetched_at: 1_760_000_100,
          },
        }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /copy evidence proof/i }),
    );

    expect(await screen.findByText(/evidence proof copied/i)).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = JSON.parse(writeText.mock.calls[0][0] as string) as {
      mint: string;
      evidence_hash: string;
      receipts: Record<string, { endpoint: string; fetched_at: number }>;
    };
    expect(copied.mint).toBe(RESULT.evidence.address);
    expect(copied.evidence_hash).toBe(RESULT.evidence_hash);
    expect(copied.receipts.safety.endpoint).toContain("/info");
  });

  it("falls back to execCommand when the clipboard is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execCommand,
      configurable: true,
    });

    render(<ScanCard result={RESULT} />);
    fireEvent.click(
      screen.getByRole("button", { name: /copy evidence proof/i }),
    );

    expect(await screen.findByText(/evidence proof copied/i)).toBeInTheDocument();
    expect(execCommand).toHaveBeenCalledWith("copy");
  });

  it("downloads the evidence proof as a mint-scoped JSON file", () => {
    const createObjectURL = vi
      .fn()
      .mockReturnValue("blob:thepasar-proof");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
    });
    let clickedDownload = "";
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedDownload = this.download;
      });

    render(<ScanCard result={RESULT} />);
    fireEvent.click(screen.getByRole("button", { name: /download json/i }));

    expect(click).toHaveBeenCalledTimes(1);
    expect(clickedDownload).toBe(
      `thepasar-evidence-${RESULT.evidence.address}.json`,
    );
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:thepasar-proof");
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe("application/json");
  });
});
