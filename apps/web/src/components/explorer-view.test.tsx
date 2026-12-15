import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ExplorerView } from "@/components/explorer-view";
import type { ExplorerFeed } from "@/lib/types";

const TWO = "7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const POOL = "HdngvFTYVLFETcmv5ND3G3upH4yNR5r6NLyFUJtYD5mo";

function feed(overrides: Partial<ExplorerFeed> = {}): ExplorerFeed {
  return {
    tokens: [
      {
        address: TWO,
        name: "TwoStrangers",
        symbol: "TWO",
        image: null,
        coingecko_coin_id: "twostrangers",
        price_usd: 0.003,
        change_24h: 52.09,
        liquidity_usd: 203_290,
        volume_24h: 2_027_876,
        buys_24h: 11_220,
        sells_24h: 9_912,
      },
      {
        address: WIF,
        name: "dogwifhat",
        symbol: "WIF",
        image: null,
        coingecko_coin_id: "dogwifcoin",
        price_usd: 0.11,
        change_24h: -2.5,
        liquidity_usd: 50_000,
        volume_24h: 120_000,
        buys_24h: 80,
        sells_24h: 95,
      },
    ],
    pools: [
      {
        address: POOL,
        name: "TWO / SOL",
        dex: "PumpSwap",
        base_address: TWO,
        base_symbol: "TWO",
        quote_symbol: "SOL",
        reserve_usd: 153_289,
        volume_24h: 1_777_876,
        change_24h: 52.09,
        buys_24h: 11_120,
        sells_24h: 9_792,
        pool_created_at: 1_796_818_213,
      },
    ],
    receipt: {
      endpoint: "/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex",
      fetched_at: 1_766_000_000,
    },
    fetched_at: 1_766_000_000,
    ...overrides,
  };
}

describe("ExplorerView", () => {
  it("loads trending pools and opens an insight or adds a watch", async () => {
    const loadTrending = vi.fn(async () => feed());
    const loadSearch = vi.fn(async () => feed());
    const onDeepDive = vi.fn();
    const onWatch = vi.fn();
    const onOpenChart = vi.fn();
    render(
      <ExplorerView
        loadTrending={loadTrending}
        loadSearch={loadSearch}
        onDeepDive={onDeepDive}
        onWatch={onWatch}
        watched={new Set([TWO])}
        onOpenChart={onOpenChart}
      />,
    );

    expect(
      await screen.findByRole("heading", { name: "Radar" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("TwoStrangers")).toBeInTheDocument();
    expect(screen.getByText("TWO / SOL")).toBeInTheDocument();
    expect(
      screen.getByText(/Data by CoinGecko API/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "More info for TWO" }));
    expect(onDeepDive).toHaveBeenCalledWith(TWO);

    fireEvent.click(
      screen.getByRole("button", { name: "More info for pool TWO / SOL" }),
    );
    expect(onDeepDive).toHaveBeenCalledWith(TWO);

    fireEvent.click(screen.getByRole("button", { name: "Watch WIF" }));
    expect(onWatch).toHaveBeenCalledWith(WIF);

    fireEvent.click(screen.getByRole("button", { name: "View TWO" }));
    expect(onOpenChart).toHaveBeenCalledTimes(1);
  });

  it("shows a dialog instead of watching when the watchlist is full", async () => {
    const onWatch = vi.fn();
    render(
      <ExplorerView
        loadTrending={vi.fn(async () => feed())}
        loadSearch={vi.fn(async () => feed())}
        onDeepDive={vi.fn()}
        onWatch={onWatch}
        watched={new Set(["a", "b", "c", "d", "e", "f"])}
      />,
    );

    const watch = await screen.findByRole("button", { name: "Watch WIF" });
    expect(watch).not.toBeDisabled();
    fireEvent.click(watch);
    expect(screen.getByText("Watchlist full")).toBeInTheDocument();
    expect(onWatch).not.toHaveBeenCalled();
  });

  it("searches by query and clears back to trending", async () => {
    const loadTrending = vi.fn(async () => feed());
    const searchFeed = feed({
      tokens: [
        {
          address: WIF,
          name: "dogwifhat",
          symbol: "WIF",
          image: null,
          coingecko_coin_id: "dogwifcoin",
          price_usd: 0.11,
          change_24h: 1.2,
          liquidity_usd: 80_000,
          volume_24h: 90_000,
          buys_24h: 40,
          sells_24h: 30,
        },
      ],
      pools: [],
    });
    const loadSearch = vi.fn(async () => searchFeed);
    render(
      <ExplorerView
        loadTrending={loadTrending}
        loadSearch={loadSearch}
        onDeepDive={vi.fn()}
        onWatch={vi.fn()}
        watched={new Set()}
      />,
    );
    await screen.findByText("TwoStrangers");

    fireEvent.change(screen.getByRole("textbox", { name: "Search Solana tokens" }), {
      target: { value: "wif" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => expect(loadSearch).toHaveBeenCalledWith("wif"));
    expect(
      await screen.findByRole("heading", { name: "Results for “wif”" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("TwoStrangers")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back to trending" }));
    expect(await screen.findByText("TwoStrangers")).toBeInTheDocument();
  });

  it("shows an empty search state and retries a failed trending load", async () => {
    const loadTrending = vi
      .fn<() => Promise<ExplorerFeed>>()
      .mockRejectedValueOnce(new Error("upstream down"))
      .mockResolvedValueOnce(feed());
    const loadSearch = vi.fn(async () =>
      feed({ tokens: [], pools: [] }),
    );
    render(
      <ExplorerView
        loadTrending={loadTrending}
        loadSearch={loadSearch}
        onDeepDive={vi.fn()}
        onWatch={vi.fn()}
        watched={new Set()}
      />,
    );

    expect(await screen.findByText("upstream down")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("TwoStrangers")).toBeInTheDocument();
    expect(loadTrending).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "BONK" }));
    expect(await screen.findByText("No Solana pools found")).toBeInTheDocument();
    expect(loadSearch).toHaveBeenCalledWith("BONK");
  });
});
