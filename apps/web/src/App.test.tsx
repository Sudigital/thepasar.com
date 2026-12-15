import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { login, privy } = vi.hoisted(() => ({
  login: vi.fn(),
  privy: { ready: true },
}));

vi.mock("@privy-io/react-auth", () => ({
  usePrivy: () => ({
    ready: privy.ready,
    authenticated: false,
    login,
    logout: vi.fn(),
    user: null,
    getAccessToken: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

import App, { PRIVY_READY_TIMEOUT_MS } from "@/App";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";

afterEach(() => {
  privy.ready = true;
  vi.useRealTimers();
});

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

  it("opens the Explorer from the sidebar and marks it active", () => {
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

    expect(screen.getByRole("button", { name: "Explorer" })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByRole("button", { name: "Chart" })).toHaveAttribute(
      "data-active",
      "false",
    );
    fireEvent.click(screen.getByRole("button", { name: "Explorer" }));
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
      screen.queryByRole("button", { name: "Explorer" }),
    ).not.toBeInTheDocument();
  });
});
