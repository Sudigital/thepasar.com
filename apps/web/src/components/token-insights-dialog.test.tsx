import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TokenInsightsDialog } from "@/components/token-insights-dialog";
import type { Timeframe } from "@/lib/timeframes";
import type {
  HistorySeries,
  Prediction,
  TokenInsight,
  WatchRule,
} from "@/lib/types";

type LoadInsights = (
  address: string,
  timeframe: Timeframe,
  refresh: boolean,
) => Promise<TokenInsight>;

const FETCHED_AT = 1_766_000_000;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function insight(overrides: Partial<TokenInsight> = {}): TokenInsight {
  return {
    address: "mint",
    timeframe: "1h",
    window: "h1",
    fetched_at: FETCHED_AT,
    token: {
      address: "mint",
      name: "Alphabet xStock",
      symbol: "GOOGLx",
      image: null,
      description: "A tokenized share of Alphabet.",
      categories: ["Tokenized Stocks"],
      websites: ["https://xstocks.com"],
      twitter: "xStocksFi",
      telegram: null,
      gt_verified: true,
      coingecko_coin_id: "alphabet-xstock",
      gt_score_details: {
        pool: 34.3,
        transaction: 64,
        creation: 100,
        info: 100,
        holders: 87.5,
      },
    },
    market: {
      price_usd: 271.7,
      change_24h: -0.15,
      market_cap: 199_000_000,
      fdv: 210_000_000,
      volume_24h: 18_000_000,
      liquidity_usd: 204_000,
      pool_age_days: 10,
      buys_24h: 100,
      sells_24h: 200,
      high_24h: 272,
      low_24h: 269,
    },
    safety: {
      verdict: "caution",
      reasons: ["Liquidity is thin."],
      evidence: {
        address: "mint",
        name: "Alphabet xStock",
        symbol: "GOOGLx",
        price_usd: 271.7,
        change_24h: -0.15,
        liquidity_usd: 204_000,
        security_checked: true,
        observed_at: FETCHED_AT,
      },
      evidence_hash: "abc123def456",
      computed_by: "ThePasar",
      data_by: "CoinGecko API",
    },
    holders: {
      count: 66_640,
      top_10_pct: 67.244,
      distribution: {
        top_10: 67.244,
        next_10: 13.3606,
        next_20: 6.2487,
        rest: 13.1467,
      },
      top: [
        {
          rank: 1,
          address: "holder-1",
          label: null,
          amount: 28_712.7,
          percentage: 17.9,
          value_usd: 7_806_350,
        },
      ],
      updated_at: FETCHED_AT,
    },
    pools: [
      {
        address: "pool-1",
        name: "GOOGLx / USDC",
        dex: "Orca",
        reserve_usd: 204_683,
        price_usd: 271.87,
        price_change_pct: 0.02,
        volume_usd: 7_539,
        buys: 35,
        sells: 68,
        unique_traders: 42,
        pool_created_at: FETCHED_AT,
        windows: {
          m5: {
            volume_usd: 100,
            price_change_pct: 0.01,
            buys: 1,
            sells: 2,
            unique_traders: 3,
          },
          m15: {
            volume_usd: 988,
            price_change_pct: 0.14,
            buys: 3,
            sells: 32,
            unique_traders: 20,
          },
          m30: {
            volume_usd: 2_000,
            price_change_pct: 0.23,
            buys: 9,
            sells: 38,
            unique_traders: 24,
          },
          h1: {
            volume_usd: 7_539,
            price_change_pct: 0.02,
            buys: 35,
            sells: 68,
            unique_traders: 42,
          },
          h6: {
            volume_usd: 109_252,
            price_change_pct: 0.07,
            buys: 397,
            sells: 595,
            unique_traders: 159,
          },
          h24: {
            volume_usd: 308_885,
            price_change_pct: -0.21,
            buys: 1_063,
            sells: 1_709,
            unique_traders: 459,
          },
        },
      },
    ],
    traders: [
      {
        address: "trader-1",
        realized_pnl_usd: 3_416_324,
        unrealized_pnl_usd: null,
        token_balance: null,
        average_buy_price_usd: 358.82,
        average_sell_price_usd: 323.87,
        total_buy_count: 4518,
        total_sell_count: 14_431,
        total_buy_usd: 2_025_142,
        total_sell_usd: 5_441_466,
        explorer_url: "https://solscan.io/account/trader-1",
      },
    ],
    trades: [
      {
        tx_hash: "tx-1",
        timestamp: FETCHED_AT,
        kind: "sell",
        volume_usd: 21.17,
        price_usd: 271.87,
        dex: "orca",
        pool_address: "pool-1",
        from_token_address: "mint",
        to_token_address: "usdc",
        from_amount: 0.03,
        to_amount: 10,
        tx_from_address: "wallet-1",
      },
    ],
    rwa: {
      id: "alphabet-class-a",
      name: "Alphabet Class A",
      symbol: "googl",
      asset_type: "stock",
      image: null,
      market: {
        price_usd: 270.8,
        market_cap: 199_107_953,
        volume_24h: 18_043_030,
        change_24h: -0.15,
        high_24h: 271.5,
        low_24h: 269.7,
      },
      tokens: [
        {
          id: "alphabet-xstock",
          symbol: "googlx",
          name: "Alphabet xStock",
          issuer: { id: "xstocks-ecosystem", name: "xStocks" },
          solana_address: "mint",
          platforms: { solana: "mint", ethereum: "0xabc" },
        },
      ],
      markets: [
        {
          market: "Orca",
          market_logo: null,
          base: "mint",
          target: "usdc",
          price_usd: 271,
          volume_usd: 6095,
          trade_url: "https://trade.test/1",
          coin_id: "alphabet-xstock",
        },
      ],
      off_hours: {
        open_hours: 100,
        closed_hours: 200,
        open_avg_abs_pct: 0.5,
        closed_avg_abs_pct: 1.2,
        open_max_abs_pct: 1.5,
        closed_max_abs_pct: 3,
        largest_closed: [
          {
            timestamp: FETCHED_AT,
            change_pct: -3,
            session: "closed",
          },
        ],
      },
    },
    news: [
      {
        title: "Alphabet xStock adjustment",
        url: "https://news.test/1",
        image: null,
        author: "kucoin",
        source: "Tree News",
        posted_at: FETCHED_AT,
        related_coin_ids: ["alphabet-xstock"],
      },
    ],
    market_context: {
      global: {
        total_market_cap_usd: 2_400_000_000_000,
        total_volume_usd: 90_000_000_000,
        market_cap_change_percentage_24h_usd: 1.5,
        btc_dominance: 55.2,
        eth_dominance: 12.1,
        active_cryptocurrencies: 18_000,
      },
      gainers: [
        {
          id: "gain",
          name: "Gainer",
          symbol: "gain",
          image: null,
          price_usd: 1,
          change_24h: 20,
          market_cap: 1000,
        },
      ],
      losers: [
        {
          id: "lose",
          name: "Loser",
          symbol: "lose",
          image: null,
          price_usd: 2,
          change_24h: -20,
          market_cap: 2000,
        },
      ],
      trending: [
        {
          id: "trend",
          name: "Trending",
          symbol: "trnd",
          image: null,
          market_cap_rank: 12,
          price_usd: 3,
          change_24h: 5,
        },
      ],
    },
    errors: {},
    receipts: {
      market: { endpoint: "/onchain/networks/solana/tokens/mint/info", fetched_at: FETCHED_AT },
      safety: { endpoint: "/onchain/networks/solana/tokens/mint/info", fetched_at: FETCHED_AT },
      holders: { endpoint: "/onchain/networks/solana/tokens/mint/top_holders", fetched_at: FETCHED_AT },
      pools: { endpoint: "/onchain/networks/solana/tokens/mint/pools", fetched_at: FETCHED_AT },
      traders: { endpoint: "/onchain/networks/solana/tokens/mint/top_traders", fetched_at: FETCHED_AT },
      trades: { endpoint: "/onchain/networks/solana/tokens/mint/trades", fetched_at: FETCHED_AT },
      rwa: { endpoint: "/rwas/alphabet-class-a", fetched_at: FETCHED_AT },
      news: { endpoint: "/news?coin_id=alphabet-xstock", fetched_at: FETCHED_AT },
      market_context: {
        endpoint: "/global + /coins/top_gainers_losers + /search/trending",
        fetched_at: FETCHED_AT,
      },
    },
    ...overrides,
  };
}

function renderDialog(
  loadInsights: LoadInsights,
    options: {
      address?: string;
      initialTab?: string;
      alertEvidenceHash?: string | null;
      tokenOrder?: string[];
      onNavigate?: (address: string) => void;
      rules?: WatchRule[];
      predictions?: Prediction[];
      history?: HistorySeries[];
      onRemove?: (address: string) => void;
    } = {},
) {
  return render(
    <TokenInsightsDialog
      open
      address={options.address ?? "mint"}
      timeframe="1h"
      initialTab={options.initialTab}
      alertEvidenceHash={options.alertEvidenceHash}
      tokenOrder={options.tokenOrder ?? ["mint"]}
      onOpenChange={vi.fn()}
      onNavigate={options.onNavigate}
      loadInsights={loadInsights}
      rules={options.rules}
      predictions={options.predictions}
      history={options.history}
      onRemove={options.onRemove}
    />,
  );
}

describe("TokenInsightsDialog", () => {
  it("opens the Safety tab when initialTab is safety", async () => {
    renderDialog(vi.fn().mockResolvedValue(insight()), { initialTab: "safety" });

    const safety = await screen.findByRole("tab", { name: "Safety" });
    expect(safety).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("GT score detail")).toBeVisible();
    expect(await screen.findByText("34.3 / 100")).toBeVisible();
  });

  it("shows a loading state while a deep-linked Safety tab loads", async () => {
    const { promise, resolve: resolveInsight } = deferred<TokenInsight>();
    const loadInsights = vi.fn(() => promise);
    renderDialog(loadInsights, { initialTab: "safety" });

    expect(
      screen.getByRole("status", { name: /loading token insights/i }),
    ).toBeInTheDocument();

    await act(async () => {
      resolveInsight(insight());
    });

    const safety = await screen.findByRole("tab", { name: "Safety" });
    expect(safety).toHaveAttribute("aria-selected", "true");
  });

  it("shows the linked alert evidence hash on the Safety tab", async () => {
    const hash = "b".repeat(64);
    renderDialog(vi.fn().mockResolvedValue(insight()), {
      initialTab: "safety",
      alertEvidenceHash: hash,
    });

    expect(await screen.findByText("Linked alert evidence")).toBeInTheDocument();
    expect(await screen.findByText(hash)).toBeInTheDocument();
  });

  it("shows a retry error when an initial Safety deep link fails to load", async () => {
    const loadInsights = vi.fn().mockRejectedValue(new Error("insights failed"));
    renderDialog(loadInsights, { initialTab: "safety" });

    expect(await screen.findByText("insights failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("renders the summary, tabs, receipts, and attribution", async () => {
    renderDialog(vi.fn().mockResolvedValue(insight()));

    expect((await screen.findAllByText(/Alphabet xStock/)).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getByRole("tab", { name: "Safety" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Market" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Pools" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Activity" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Tokenized stock" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /CoinGecko · \/onchain\/networks\/solana\/tokens\/mint\/info/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Data by CoinGecko API/i),
    ).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Safety" }));
    expect(await screen.findByText("GT score detail")).toBeVisible();
    expect(await screen.findByText("34.3 / 100")).toBeVisible();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Market" }));
    expect(await screen.findByText("Global market")).toBeVisible();
    expect(await screen.findByText("BTC dominance")).toBeVisible();
    expect(await screen.findByText("Top gainers")).toBeVisible();
    expect(await screen.findByText("Trending searches")).toBeVisible();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Pools" }));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Pools" })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect((await screen.findAllByText(/GOOGLx \/ USDC/)).length).toBeGreaterThan(
      0,
    );
    expect(await screen.findByText(/Momentum by window/)).toBeVisible();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Activity" }));
    expect(await screen.findByText(/Recent trades/)).toBeVisible();
    expect(await screen.findByText("Maker")).toBeVisible();
    expect(await screen.findByText("Amounts")).toBeVisible();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Tokenized stock" }));
    expect(await screen.findByText("Alphabet Class A")).toBeVisible();
    expect(await screen.findByText("xStocks")).toBeVisible();
    expect(await screen.findByText("Off-hours moves")).toBeVisible();
    expect(await screen.findByText("Closed avg")).toBeVisible();
  });

  it("hides tabs with no data", async () => {
    renderDialog(
      vi.fn().mockResolvedValue(
        insight({
          pools: [],
          traders: [],
          trades: [],
          rwa: null,
          market_context: null,
          errors: {},
        }),
      ),
    );

    await screen.findByRole("tab", { name: "Safety" });
    expect(
      screen.queryByRole("tab", { name: "Market" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Pools" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Activity" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Tokenized stock" }),
    ).not.toBeInTheDocument();
  });

  it("asks for a refresh when refresh is pressed", async () => {
    const loadInsights = vi.fn().mockResolvedValue(insight());
    renderDialog(loadInsights);

    expect((await screen.findAllByText(/Alphabet xStock/)).length).toBeGreaterThan(
      0,
    );
    expect(loadInsights).toHaveBeenCalledWith("mint", "1h", false);

    fireEvent.click(screen.getByRole("button", { name: /refresh/i }));

    await waitFor(() =>
      expect(loadInsights).toHaveBeenLastCalledWith("mint", "1h", true),
    );
  });

  it("hides Remove for a token outside the watchlist", async () => {
    renderDialog(vi.fn().mockResolvedValue(insight()));

    expect(
      (await screen.findAllByText(/Alphabet xStock/)).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /^remove$/i }),
    ).not.toBeInTheDocument();
  });

  it("confirms removal from the watchlist", async () => {
    const onRemove = vi.fn();
    renderDialog(vi.fn().mockResolvedValue(insight()), { onRemove });

    expect(
      (await screen.findAllByText(/Alphabet xStock/)).length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));
    expect(screen.getByText("Remove token?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^remove token$/i }));
    expect(onRemove).toHaveBeenCalledWith("mint");
  });

  it("navigates the token order with arrows, keyboard, and swipe", async () => {
    const onNavigate = vi.fn();
    renderDialog(vi.fn().mockResolvedValue(insight()), {
      tokenOrder: ["mint", "second"],
      onNavigate,
    });

    expect((await screen.findAllByText(/Alphabet xStock/)).length).toBeGreaterThan(
      0,
    );

    const header = screen
      .getByRole("button", { name: "Next token" })
      .closest('[data-slot="dialog-header"]');
    expect(header).not.toBeNull();
    expect(header).toContainElement(
      screen.getByRole("button", { name: "Previous token" }),
    );
    expect(screen.getByLabelText("Token 1 of 2")).toHaveTextContent("1/2");

    fireEvent.click(screen.getByRole("button", { name: "Next token" }));
    expect(onNavigate).toHaveBeenCalledWith("second");
    onNavigate.mockClear();

    const swipe = screen.getByTestId("token-insights-swipe");
    fireEvent.pointerDown(swipe, { clientX: 220, clientY: 100 });
    fireEvent.pointerUp(swipe, { clientX: 100, clientY: 100 });
    expect(onNavigate).toHaveBeenCalledWith("second");
    onNavigate.mockClear();

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNavigate).toHaveBeenCalledWith("second");
  });

  it("shows token-scoped strategy and prediction tabs", async () => {
    const rule: WatchRule = {
      id: "rule-1",
      address: "mint",
      conditions: { metric: "price", operator: "lt", value: 250 },
      intervalSecs: 300,
      telegramEnabled: true,
      active: true,
      monitorId: "monitor-1",
      createdAt: "2026-12-13T00:00:00.000Z",
    };
    const prediction: Prediction = {
      id: "prediction-1",
      address: "mint",
      direction: "up",
      targetPrice: 300,
      horizonHours: 168,
      note: "Breakout",
      createdAt: new Date().toISOString(),
    };
    const history: HistorySeries[] = [
      {
        address: "mint",
        pool: "pool",
        points: Array.from({ length: 100 }, (_, index) => {
          const close = 250 + Math.sin(index / 7) * 5 + index;
          return {
            time: 1_760_000_000 + index * 3_600,
            close,
            open: close,
            high: close * 1.01,
            low: close * 0.99,
            volume: 1_000 + index,
          };
        }),
      },
    ];
    renderDialog(vi.fn().mockResolvedValue(insight()), {
      rules: [rule],
      predictions: [prediction],
      history,
    });

    await screen.findAllByText(/Alphabet xStock/);
    const strategyTab = screen.getByRole("tab", { name: "Strategy" });
    fireEvent.mouseDown(strategyTab);
    fireEvent.click(strategyTab);
    expect(await screen.findByText(/drops below 250 price/)).toBeInTheDocument();

    const predictionTab = screen.getByRole("tab", { name: "Prediction" });
    fireEvent.mouseDown(predictionTab);
    fireEvent.click(predictionTab);
    expect(await screen.findByText(/Monte Carlo GBM/)).toBeInTheDocument();
    expect(screen.getByText("Breakout")).toBeInTheDocument();
  });

  it("keeps Strategy and Prediction tabs usable while insights load", async () => {
    renderDialog(vi.fn().mockReturnValue(new Promise(() => {})));

    const strategyTab = screen.getByRole("tab", { name: "Strategy" });
    fireEvent.mouseDown(strategyTab);
    fireEvent.click(strategyTab);
    expect(
      await screen.findByText(/no threshold rule for this token/i),
    ).toBeInTheDocument();

    const predictionTab = screen.getByRole("tab", { name: "Prediction" });
    fireEvent.mouseDown(predictionTab);
    fireEvent.click(predictionTab);
    expect(
      await screen.findByText(/no prediction for this token/i),
    ).toBeInTheDocument();
  });

  it("keeps Strategy and Prediction tabs when the insight request fails", async () => {
    const loadInsights = vi.fn().mockRejectedValue(new Error("insights failed"));
    renderDialog(loadInsights);

    expect(await screen.findByText("insights failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    const strategyTab = screen.getByRole("tab", { name: "Strategy" });
    fireEvent.mouseDown(strategyTab);
    fireEvent.click(strategyTab);
    expect(
      await screen.findByText(/no threshold rule for this token/i),
    ).toBeInTheDocument();
  });

  it("shows a retry state when the request fails", async () => {
    const loadInsights = vi.fn().mockRejectedValue(new Error("insights failed"));
    renderDialog(loadInsights);

    expect(await screen.findByText("insights failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
