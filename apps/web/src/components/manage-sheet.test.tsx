import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ManageSheet } from "@/components/manage-sheet";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";

const SAVED: SavedJsonStrategy = {
  id: "saved-1",
  name: "Saved strategy",
  addresses: ["a"],
  config: {
    name: "Saved strategy",
    signals: ["ema_cross"],
    combineMode: "AND",
    filters: [],
  },
  intervalSecs: 300,
  telegramEnabled: true,
  results: [],
  createdAt: "2026-12-13T00:00:00.000Z",
};

describe("ManageSheet", () => {
  it("lists saved JSON strategies and attribution", () => {
    render(
      <ManageSheet
        open
        onOpenChange={vi.fn()}
        tab="strategies"
        onTabChange={vi.fn()}
        addresses={[]}
        loading={false}
        signals={[]}
        rules={[]}
        jsonStrategies={[SAVED]}
        onDeleteJsonStrategy={vi.fn()}
        predictions={[]}
        prices={{}}
        meta={{}}
        pending={false}
        scanAddress=""
        onScanAddressChange={vi.fn()}
        scanPending={false}
        scanResult={null}
        onScanSubmit={vi.fn()}
        onScan={vi.fn()}
        onWatch={vi.fn()}
        onDeleteAddress={vi.fn()}
        onDeleteRule={vi.fn()}
        onAddStrategy={vi.fn()}
        onAddPrediction={vi.fn()}
      />,
    );

    expect(screen.getByText("Saved JSON strategies")).toBeInTheDocument();
    expect(screen.getByText("Saved strategy")).toBeInTheDocument();
    expect(screen.getByText(/Data by Coingecko API/)).toBeInTheDocument();
  });

  it("disables mutating controls in read-only mode", () => {
    const baseProps = {
      open: true,
      onOpenChange: vi.fn(),
      onTabChange: vi.fn(),
      addresses: [
        {
          id: "address-1",
          address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
          label: null,
          createdAt: "2026-12-14T00:00:00.000Z",
        },
      ],
      loading: false,
      signals: [],
      rules: [],
      jsonStrategies: [],
      onDeleteJsonStrategy: vi.fn(),
      predictions: [],
      prices: {},
      meta: {},
      pending: false,
      scanAddress: "",
      onScanAddressChange: vi.fn(),
      scanPending: false,
      scanResult: null,
      onScanSubmit: vi.fn(),
      onScan: vi.fn(),
      onWatch: vi.fn(),
      onDeleteAddress: vi.fn(),
      onDeleteRule: vi.fn(),
      onAddStrategy: vi.fn(),
      onAddPrediction: vi.fn(),
      readOnly: true,
    };
    const { rerender } = render(
      <ManageSheet {...baseProps} tab="watchlist" />,
    );
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();

    rerender(<ManageSheet {...baseProps} tab="strategies" />);
    expect(
      screen.getByRole("button", { name: "Add strategy" }),
    ).toBeDisabled();

    rerender(<ManageSheet {...baseProps} tab="predictions" />);
    expect(
      screen.getByRole("button", { name: "Add prediction" }),
    ).toBeDisabled();
  });

  it("shows token symbols in watchlist rows instead of bare mints", () => {
    render(
      <ManageSheet
        open
        onOpenChange={vi.fn()}
        tab="watchlist"
        onTabChange={vi.fn()}
        addresses={[
          {
            id: "address-1",
            address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
            label: null,
            createdAt: "2026-12-14T00:00:00.000Z",
          },
        ]}
        loading={false}
        signals={[]}
        rules={[]}
        jsonStrategies={[]}
        onDeleteJsonStrategy={vi.fn()}
        predictions={[]}
        prices={{}}
        meta={{
          DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
            symbol: "BONK",
            name: "Bonk",
            image: null,
          },
        }}
        pending={false}
        scanAddress=""
        onScanAddressChange={vi.fn()}
        scanPending={false}
        scanResult={null}
        onScanSubmit={vi.fn()}
        onScan={async () => {}}
        onWatch={vi.fn()}
        onDeleteAddress={vi.fn()}
        onDeleteRule={vi.fn()}
        onAddStrategy={vi.fn()}
        onAddPrediction={vi.fn()}
      />,
    );

    expect(screen.getByText("$BONK")).toBeInTheDocument();
  });

  it("shows a watchlist label once when it duplicates the token name", () => {
    render(
      <ManageSheet
        open
        onOpenChange={vi.fn()}
        tab="watchlist"
        onTabChange={vi.fn()}
        addresses={[
          {
            id: "address-1",
            address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
            label: "Bonk",
            createdAt: "2026-12-14T00:00:00.000Z",
          },
        ]}
        loading={false}
        signals={[]}
        rules={[]}
        jsonStrategies={[]}
        onDeleteJsonStrategy={vi.fn()}
        predictions={[]}
        prices={{}}
        meta={{
          DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
            symbol: "BONK",
            name: "Bonk",
            image: null,
          },
        }}
        pending={false}
        scanAddress=""
        onScanAddressChange={vi.fn()}
        scanPending={false}
        scanResult={null}
        onScanSubmit={vi.fn()}
        onScan={async () => {}}
        onWatch={vi.fn()}
        onDeleteAddress={vi.fn()}
        onDeleteRule={vi.fn()}
        onAddStrategy={vi.fn()}
        onAddPrediction={vi.fn()}
      />,
    );

    expect(screen.getAllByText("Bonk")).toHaveLength(1);
  });
});
