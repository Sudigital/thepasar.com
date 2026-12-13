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

import App, { PRIVY_READY_TIMEOUT_MS } from "@/App";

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
    fireEvent.click(screen.getByRole("button", { name: /sign in to watch/i }));
    expect(login).toHaveBeenCalledTimes(1);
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
});
