import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PredictionForm } from "@/components/prediction-form";
import { RuleForm } from "@/components/rule-form";
import type { WatchAddress, WatchRule } from "@/lib/types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

const ADDRESS: WatchAddress = {
  id: "435db605-131c-81d5-8a5a-fa3975e46390",
  address: BONK,
  label: "Bonk",
  createdAt: "2026-12-13T00:00:00.000Z",
};

describe("RuleForm", () => {
  it("previews a JEV decision before saving", async () => {
    const onPreview = vi.fn().mockResolvedValue({
      kind: "strategy",
      model: "jev-1.14.0",
      analyzedAt: 1,
      answer: {
        type: "choice",
        choice: "wait",
        confidence: 0.52,
        probabilities: { add: 0.13, wait: 0.52, skip: 0.35 },
      },
    });
    const onCreate = vi.fn();
    render(
      <RuleForm
        addresses={[ADDRESS]}
        onCreate={onCreate}
        onPreview={onPreview}
        pending={false}
      />,
    );

    fireEvent.change(screen.getByLabelText("Threshold"), {
      target: { value: "0.5" },
    });
    const previewTab = screen.getByRole("tab", { name: /preview/i });
    fireEvent.mouseDown(previewTab);
    fireEvent.click(previewTab);
    const previewButton = await screen.findByRole("button", {
      name: /JEV preview/i,
    });
    fireEvent.click(previewButton);

    await waitFor(() =>
      expect(onPreview).toHaveBeenCalledWith({
        address: BONK,
        addresses: [BONK],
        conditions: { metric: "price", operator: "lt", value: 0.5 },
        intervalSecs: 300,
        telegramEnabled: true,
      }),
    );
    expect(await screen.findByText(/wait 52%/i)).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("caps a saved strategy at six tokens", async () => {
    const addresses = Array.from({ length: 7 }, (_, index) => ({
      id: `id-${index}`,
      address: `address-${index}`,
      label: `Token ${index}`,
      createdAt: "2026-12-13T00:00:00.000Z",
    }));
    render(
      <RuleForm addresses={addresses} onCreate={vi.fn()} pending={false} />,
    );

    const trigger = screen.getByRole("button", { name: /Token 0/ });
    fireEvent.pointerDown(trigger);
    fireEvent.click(trigger);

    for (const index of [1, 2, 3, 4, 5]) {
      fireEvent.click(
        screen.getByRole("menuitemcheckbox", {
          name: new RegExp(`Token ${index}`),
        }),
      );
    }
    const seventh = screen.getByRole("menuitemcheckbox", {
      name: /Token 6/,
    });
    expect(seventh).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(seventh);
    expect(screen.getByText(/6 selected/)).toBeInTheDocument();
  });

  it("prefills a token and opens the rule in edit mode", async () => {
    const other: WatchAddress = {
      id: "other-id",
      address: "other-address",
      label: "Other",
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    const rule: WatchRule = {
      id: "rule-1",
      address: other.address,
      conditions: { metric: "price", operator: "gt", value: 2.5 },
      intervalSecs: 60,
      telegramEnabled: false,
      active: true,
      monitorId: "monitor-1",
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    render(
      <RuleForm
        addresses={[ADDRESS, other]}
        initialAddress={other.address}
        editingRule={rule}
        onCreate={vi.fn()}
        onUpdate={vi.fn()}
        pending={false}
      />,
    );

    expect(screen.getByLabelText("Threshold")).toHaveValue("2.5");
    expect(screen.getByRole("button", { name: /Update strategy/i })).toBeInTheDocument();
    expect(screen.getAllByText("Other").length).toBeGreaterThan(0);
  });

  it("prefills the prediction token", async () => {
    const other: WatchAddress = {
      id: "other-id",
      address: "other-address",
      label: "Other",
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    const onPreview = vi.fn().mockResolvedValue({
      kind: "prediction",
      model: "jev-1.14.0",
      analyzedAt: 1,
      answer: { type: "noul", noul: 0.7, rationale: null },
    });
    render(
      <PredictionForm
        addresses={[ADDRESS, other]}
        initialAddress={other.address}
        prices={{ [other.address]: 1.2 }}
        onCreate={vi.fn()}
        onPreview={onPreview}
        pending={false}
      />,
    );

    fireEvent.change(screen.getByLabelText("Target price (USD)"), {
      target: { value: "1.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /JEV preview/i }));

    await waitFor(() =>
      expect(onPreview).toHaveBeenCalledWith(
        expect.objectContaining({ address: other.address, entryPrice: 1.2 }),
      ),
    );
  });

  it("toggles source modules into the strategy JSON", async () => {
    render(<RuleForm addresses={[ADDRESS]} onCreate={vi.fn()} pending={false} />);

    const jsonTab = screen.getByRole("tab", { name: /json/i });
    fireEvent.mouseDown(jsonTab);
    fireEvent.click(jsonTab);

    const mfi = screen.getByRole("button", { name: "MFI flow" });
    fireEvent.click(mfi);
    expect(
      (screen.getByLabelText("Strategy JSON") as HTMLTextAreaElement).value,
    ).toContain('"mfi_flow"');

    const adx = screen.getByRole("button", { name: "ADX trend" });
    fireEvent.click(adx);
    expect(
      (screen.getByLabelText("Strategy JSON") as HTMLTextAreaElement).value,
    ).toContain('"adx_trend"');
  });

  it("creates a price-below rule with the selected interval", async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined);
    render(<RuleForm addresses={[ADDRESS]} onCreate={onCreate} pending={false} />);

    fireEvent.change(screen.getByLabelText("Threshold"), {
      target: { value: "0.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save strategy/i }));

    await waitFor(() =>
      expect(onCreate).toHaveBeenCalledWith({
        address: BONK,
        addresses: [BONK],
        conditions: { metric: "price", operator: "lt", value: 0.5 },
        intervalSecs: 300,
        telegramEnabled: true,
      }),
    );
  });

  it("rejects a zero price threshold", async () => {
    const onCreate = vi.fn();
    render(<RuleForm addresses={[ADDRESS]} onCreate={onCreate} pending={false} />);
    fireEvent.change(screen.getByLabelText("Threshold"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save strategy/i }));
    expect(
      await screen.findByText(/greater than zero/i),
    ).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("rejects an up target below the current price", async () => {
    const onPreview = vi.fn();
    render(
      <PredictionForm
        addresses={[ADDRESS]}
        prices={{ [BONK]: 0.1 }}
        onCreate={vi.fn()}
        onPreview={onPreview}
        pending={false}
      />,
    );
    fireEvent.change(screen.getByLabelText("Target price (USD)"), {
      target: { value: "0.05" },
    });
    fireEvent.click(screen.getByRole("button", { name: /JEV preview/i }));
    expect(
      await screen.findByText(/up target must be above/i),
    ).toBeInTheDocument();
    expect(onPreview).not.toHaveBeenCalled();
  });

  it("shows the token name and symbol in the prediction picker", () => {
    render(
      <PredictionForm
        addresses={[ADDRESS]}
        meta={{ [BONK]: { name: "Bonk", symbol: "BONK", image: null } }}
        onCreate={vi.fn()}
        pending={false}
      />,
    );
    expect(screen.getAllByText(/Bonk/).length).toBeGreaterThan(0);
  });
})
