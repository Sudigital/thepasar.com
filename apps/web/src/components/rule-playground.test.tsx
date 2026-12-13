import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RulePlayground } from "@/components/rule-playground";

describe("RulePlayground", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("submits the rule and renders the edge decision", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        result: true,
        snapshot: {
          asset: "bitcoin",
          currency: "usd",
          price: 145,
          change_24h: -6.2,
          market_cap: 2_800_000_000_000,
          volume_24h: 41_000_000_000,
          updated_at: 1_760_000_000,
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<RulePlayground />);
    fireEvent.click(screen.getByRole("button", { name: /evaluate price/i }));

    expect(await screen.findByText("TRUE")).toBeInTheDocument();
    expect(screen.getByText("$145.00")).toBeInTheDocument();
    expect(screen.getByText("-6.20%")).toBeInTheDocument();

    const request = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(request[0]).toBe("/api/price/evaluate");

    const payload = JSON.parse(String(request[1].body)) as {
      asset: string;
      currency: string;
      rule: unknown;
    };
    expect(payload.asset).toBe("bitcoin");
    expect(payload.currency).toBe("usd");
    expect(payload.rule).toEqual({ "<=": [{ var: "change_24h" }, -5] });
  });

  it("rejects non-JSON rules before calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(<RulePlayground />);
    fireEvent.change(screen.getByLabelText(/rule/i), {
      target: { value: "{ nope" },
    });
    fireEvent.click(screen.getByRole("button", { name: /evaluate price/i }));

    expect(await screen.findByText(/not valid JSON/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
