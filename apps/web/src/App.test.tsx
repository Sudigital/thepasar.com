import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { login, privy } = vi.hoisted(() => ({
  login: vi.fn(),
  privy: {
    ready: true,
    authenticated: false,
    token: "test-token" as string | null,
    user: null as { email?: { address?: string } } | null,
  },
}));

vi.mock("@privy-io/react-auth", () => ({
  usePrivy: () => ({
    ready: privy.ready,
    authenticated: privy.authenticated,
    login,
    logout: vi.fn(),
    user: privy.user,
    getAccessToken: vi.fn(async () => privy.token),
  }),
}));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

import App, { PRIVY_READY_TIMEOUT_MS } from "@/App";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";

afterEach(() => {
  privy.ready = true;
  privy.authenticated = false;
  privy.token = "test-token";
  privy.user = null;
  vi.useRealTimers();
  window.history.replaceState({}, "", "/");
});

function signIn() {
  privy.authenticated = true;
  privy.user = { email: { address: "trader@example.com" } };
}

function mockLiveWorkspace() {
  const fetchedAt = Math.floor(Date.now() / 1_000);
  const respond = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  const routes: Record<string, () => Response> = {
    "/v1/me": () =>
      respond({ user: { sub: "user-1", email: "trader@example.com" } }),
    "/v1/addresses": () => respond({ addresses: [] }),
    "/v1/rules": () => respond({ rules: [] }),
    "/v1/signals": () => respond({ signals: [] }),
    "/v1/predictions": () => respond({ predictions: [] }),
    "/v1/strategy-configs": () => respond({ configs: [] }),
    "/v1/explorer/trending": () =>
      respond({
        tokens: [],
        pools: [],
        receipt: { endpoint: "/coins/markets", fetched_at: fetchedAt },
        fetched_at: fetchedAt,
      }),
  };
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const route = routes[new URL(String(input)).pathname];
    if (!route) {
      throw new Error(`Unexpected request: ${String(input)}`);
    }
    return route();
  });
}

describe("App", () => {
  it("shows the sign-in and calls Privy login when logged out", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { name: /know what you're buying/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /continue with privy/i }),
    );
    expect(login).toHaveBeenCalledTimes(1);
  });

  it("opens the read-only judge demo from the sign-in screen", async () => {
    const now = Math.floor(Date.now() / 1_000);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        const request = JSON.parse(String(init?.body ?? "{}")) as {
          addresses?: string[];
        };
        const addresses = request.addresses ?? [];
        return new Response(
          JSON.stringify({
            series: addresses.map((address) => ({
              address,
              pool: "demo-pool",
              points: [
                { time: now - 3_600, close: 1 },
                { time: now, close: 1.01 },
              ],
              price_usd: 1.01,
              change_24h: -1.03,
            })),
            errors: [],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      });
    try {
      render(<App />);
      fireEvent.click(
        screen.getByRole("button", { name: /view demo/i }),
      );
      expect(await screen.findByText("Demo · read-only")).toBeInTheDocument();
      expect(await screen.findByText("Watchlist chart")).toBeInTheDocument();
      expect(await screen.findByText("Fartcoin")).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: "Signals" }).length,
      ).toBeGreaterThan(0);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("refreshes the chart quote on non-1m timeframes", async () => {
    vi.useFakeTimers();
    const now = Math.floor(Date.now() / 1_000);
    let minuteCalls = 0;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        const request = JSON.parse(String(init?.body ?? "{}")) as {
          addresses?: string[];
          timeframe?: string;
        };
        const addresses = request.addresses ?? [];
        const watchlistMinute =
          request.timeframe === "minute" && addresses.length === 3;
        if (watchlistMinute) minuteCalls += 1;
        const change = watchlistMinute && minuteCalls >= 3 ? -2.04 : -1.03;
        return new Response(
          JSON.stringify({
            series: addresses.map((address) => ({
              address,
              pool: "demo-pool",
              points: [
                { time: now - 3_600, close: 1 },
                { time: now, close: 1.01 },
              ],
              price_usd: 1.01,
              change_24h: change,
            })),
            errors: [],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      });
    try {
      render(<App />);
      fireEvent.click(screen.getByRole("button", { name: /view demo/i }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getByText("Demo · read-only")).toBeInTheDocument();
      expect(screen.getAllByText("-1.03%").length).toBeGreaterThan(0);

      const timeframe = screen.getByRole("combobox", { name: "Timeframe" });
      fireEvent.keyDown(timeframe, { key: "ArrowDown" });
      fireEvent.click(screen.getByRole("option", { name: "5m" }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(screen.getAllByText("-1.03%").length).toBeGreaterThan(0);
      expect(screen.queryByText("-2.04%")).not.toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(screen.getAllByText("-2.04%").length).toBeGreaterThan(0);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("resumes a deep link onto the Safety tab with the alert evidence hash", async () => {
    const bonk = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
    const alertHash = "b".repeat(64);
    const liveHash = "a".repeat(64);
    window.history.replaceState(
      {},
      "",
      `/?token=${bonk}&view=safety&evidence=${alertHash}`,
    );
    const now = Math.floor(Date.now() / 1_000);
    const respond = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        if (String(input).includes("/v1/demo/insights/")) {
          return respond({
            address: bonk,
            timeframe: "1m",
            window: "m1",
            fetched_at: now,
            token: null,
            market: null,
            safety: {
              verdict: "caution",
              reasons: ["Top 10 holder concentration excluding LP is high."],
              passed: ["Mint authority is renounced."],
              evidence: {
                address: bonk,
                name: "Bonk",
                symbol: "Bonk",
                price_usd: 0.0000019,
                top10_holder_pct: 40.36,
                security_checked: true,
                observed_at: now,
              },
              evidence_hash: liveHash,
              computed_by: "ThePasar",
              data_by: "Coingecko API",
              margins: [],
            },
            holders: null,
            pools: [],
            traders: [],
            trades: [],
            rwa: null,
            news: [],
            market_context: null,
            errors: {},
            receipts: {},
          });
        }
        const request = JSON.parse(String(init?.body ?? "{}")) as {
          addresses?: string[];
        };
        const addresses = request.addresses ?? [];
        return respond({
          series: addresses.map((address) => ({
            address,
            pool: "demo-pool",
            points: [
              { time: now - 3_600, close: 1 },
              { time: now, close: 1.01 },
            ],
            price_usd: 1.01,
            change_24h: -1.03,
          })),
          errors: [],
        });
      });
    try {
      render(<App />);
      fireEvent.click(screen.getByRole("button", { name: /view demo/i }));
      expect(await screen.findByText("Demo · read-only")).toBeInTheDocument();
      expect(
        await screen.findByText("Linked alert evidence"),
      ).toBeInTheDocument();
      expect(screen.getByText(alertHash)).toBeInTheDocument();
      expect(screen.getByText(liveHash)).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Safety" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      expect(
        screen.queryByRole("button", { name: /^remove$/i }),
      ).not.toBeInTheDocument();
      expect(window.location.search).toBe(
        `?token=${bonk}&view=safety&evidence=${alertHash}`,
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("restores the Radar surface from a shared URL", async () => {
    const fetchMock = mockLiveWorkspace();
    try {
      signIn();
      window.history.replaceState({}, "", "/?view=radar");
      render(<App />);

      expect(
        await screen.findByRole("heading", { name: "Radar" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Radar" })).toHaveAttribute(
        "data-active",
        "true",
      );
      expect(window.location.search).toBe("?view=radar");
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("writes the open surface to the URL", async () => {
    const fetchMock = mockLiveWorkspace();
    try {
      signIn();
      render(<App />);

      fireEvent.click(screen.getByRole("button", { name: "Radar" }));
      expect(
        await screen.findByRole("heading", { name: "Radar" }),
      ).toBeInTheDocument();
      expect(window.location.search).toBe("?view=radar");

      fireEvent.click(screen.getByRole("button", { name: "Watchlist" }));
      expect(
        await screen.findByRole("tab", { name: "Watchlist" }),
      ).toHaveAttribute("aria-selected", "true");
      expect(window.location.search).toBe("?view=watchlist");
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("returns to the root URL when the surface closes", async () => {
    const fetchMock = mockLiveWorkspace();
    try {
      signIn();
      window.history.replaceState({}, "", "/?view=watchlist");
      render(<App />);

      expect(
        await screen.findByRole("tab", { name: "Watchlist" }),
      ).toHaveAttribute("aria-selected", "true");
      expect(window.location.search).toBe("?view=watchlist");

      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(window.location.search).toBe(""));
      expect(window.location.pathname).toBe("/");
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("replaces the endless loader with a recovery panel", () => {
    vi.useFakeTimers();
    privy.ready = false;
    render(<App />);

    expect(screen.getByText(/opening pasar watch/i)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(PRIVY_READY_TIMEOUT_MS);
    });

    expect(
      screen.getByRole("heading", { name: /sign-in could not start/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reset sign-in/i }),
    ).toBeInTheDocument();
  });

  it("renders the shadcn sidebar with nav, add, and user", () => {
    render(
      <SidebarProvider>
        <AppSidebar
          identity="trader@example.com"
          activeTab={null}
          signalCount={3}
          onOverview={vi.fn()}
          onNavigate={vi.fn()}
          onAddToken={vi.fn()}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
        />
      </SidebarProvider>,
    );

    expect(screen.getByText("General")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chart" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Watchlist" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /pasar watch/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("trader@example.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chart" })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Watchlist" }),
    ).toHaveAttribute("data-active", "false");
  });

  it("opens the chosen Manage tab and returns to the chart", () => {
    const onNavigate = vi.fn();
    const onOverview = vi.fn();
    render(
      <SidebarProvider>
        <AppSidebar
          identity="trader@example.com"
          activeTab={null}
          signalCount={0}
          onOverview={onOverview}
          onNavigate={onNavigate}
          onAddToken={vi.fn()}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
        />
      </SidebarProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Watchlist" }));
    expect(onNavigate).toHaveBeenCalledWith("watchlist");

    fireEvent.click(screen.getByRole("button", { name: "Chart" }));
    expect(onOverview).toHaveBeenCalledTimes(1);
  });

  it("marks the active nav item", () => {
    render(
      <SidebarProvider>
        <AppSidebar
          identity="trader@example.com"
          activeTab="watchlist"
          signalCount={0}
          onOverview={vi.fn()}
          onNavigate={vi.fn()}
          onAddToken={vi.fn()}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
        />
      </SidebarProvider>,
    );

    expect(
      screen.getByRole("button", { name: "Watchlist" }),
    ).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("button", { name: "Chart" })).toHaveAttribute(
      "data-active",
      "false",
    );
  });

  it("shows the Add actions from the workspace menu", async () => {
    const onAddToken = vi.fn();
    render(
      <SidebarProvider>
        <AppSidebar
          identity="trader@example.com"
          activeTab={null}
          signalCount={0}
          onOverview={vi.fn()}
          onNavigate={vi.fn()}
          onAddToken={onAddToken}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
        />
      </SidebarProvider>,
    );

    fireEvent.pointerDown(
      screen.getByRole("button", { name: /pasar watch/i }),
      { button: 0, pointerType: "mouse" },
    );
    fireEvent.click(await screen.findByText("Token"));
    expect(onAddToken).toHaveBeenCalledTimes(1);
  });

  it("disables Add actions in read-only mode", async () => {
    const onAddToken = vi.fn();
    render(
      <SidebarProvider>
        <AppSidebar
          identity="Demo · read-only"
          activeTab={null}
          signalCount={0}
          onOverview={vi.fn()}
          onNavigate={vi.fn()}
          onAddToken={onAddToken}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
          readOnly
        />
      </SidebarProvider>,
    );

    expect(screen.getByText("Read-only demo")).toBeInTheDocument();
    fireEvent.pointerDown(
      screen.getByRole("button", { name: /pasar watch/i }),
      { button: 0, pointerType: "mouse" },
    );
    fireEvent.click(await screen.findByText("Token"));
    expect(onAddToken).not.toHaveBeenCalled();
  });

  it("opens Radar from the sidebar and marks it active", () => {
    const onExplorer = vi.fn();
    const { unmount } = render(
      <SidebarProvider>
        <AppSidebar
          identity="trader@example.com"
          activeTab={null}
          explorerOpen
          signalCount={0}
          onOverview={vi.fn()}
          onExplorer={onExplorer}
          onNavigate={vi.fn()}
          onAddToken={vi.fn()}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
        />
      </SidebarProvider>,
    );

    expect(screen.getByRole("button", { name: "Radar" })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByRole("button", { name: "Chart" })).toHaveAttribute(
      "data-active",
      "false",
    );
    fireEvent.click(screen.getByRole("button", { name: "Radar" }));
    expect(onExplorer).toHaveBeenCalledTimes(1);
    unmount();

    render(
      <SidebarProvider>
        <AppSidebar
          identity="Demo · read-only"
          activeTab={null}
          signalCount={0}
          onOverview={vi.fn()}
          onExplorer={onExplorer}
          onNavigate={vi.fn()}
          onAddToken={vi.fn()}
          onAddStrategy={vi.fn()}
          onAddPrediction={vi.fn()}
          onTelegram={vi.fn()}
          onLogout={vi.fn()}
          readOnly
        />
      </SidebarProvider>,
    );
    expect(
      screen.queryByRole("button", { name: "Radar" }),
    ).not.toBeInTheDocument();
  });
});
