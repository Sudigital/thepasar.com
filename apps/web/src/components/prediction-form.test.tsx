import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PredictionForm } from "@/components/prediction-form";
import type { WatchAddress } from "@/lib/types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

const ADDRESS: WatchAddress = {
  id: "435db605-131c-81d5-8a5a-fa3975e46390",
  address: BONK,
  label: "Bonk",
  createdAt: "2026-12-13T00:00:00.000Z",
};

describe("PredictionForm", () => {
  it("previews a JEV decision before saving", async () => {
    const onPreview = vi.fn().mockResolvedValue({
      kind: "prediction",
      model: "jev-1.14.0",
      analyzedAt: 1,
      answer: { type: "noul", noul: 0.72 },
    });
    const onCreate = vi.fn();
    render(
      <PredictionForm
        addresses={[ADDRESS]}
        onCreate={onCreate}
        onPreview={onPreview}
        pending={false}
      />,
    );

    fireEvent.change(screen.getByLabelText("Target price (USD)"), {
      target: { value: "0.01" },
    });
    fireEvent.click(screen.getByRole("button", { name: /JEV preview/i }));

    await waitFor(() =>
      expect(onPreview).toHaveBeenCalledWith({
        address: BONK,
        direction: "up",
        targetPrice: 0.01,
        horizonHours: 168,
        note: undefined,
      }),
    );
    expect(await screen.findByText(/JEV 72%/i)).toBeInTheDocument();
    expect(
      screen.getByText(/ThePasar's pre-save review/i),
    ).toBeInTheDocument();
    expect(onCreate).not.toHaveBeenCalled();
  });
});
