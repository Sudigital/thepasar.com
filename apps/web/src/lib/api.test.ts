import { afterEach, describe, expect, it, vi } from "vitest";

import { API_BASE, ApiError, api } from "@/lib/api";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("api", () => {
  it("sends the bearer token and the address", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ verdict: "caution" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await api.scan("jwt", BONK);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/v1/scan`);
    expect((init.headers as Record<string, string>).authorization).toBe(
      "Bearer jwt",
    );
    expect(JSON.parse(String(init.body))).toEqual({ address: BONK });
  });

  it("posts the history window", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ series: [], errors: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await api.history("jwt", [BONK], "hour", 24);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/v1/history`);
    expect(JSON.parse(String(init.body))).toEqual({
      addresses: [BONK],
      timeframe: "hour",
      limit: 24,
    });
  });

  it("throws the server message as an ApiError", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: "missing token" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.me(null)).rejects.toBeInstanceOf(ApiError);
    await expect(api.me(null)).rejects.toMatchObject({
      message: "missing token",
      status: 401,
    });
  });
});
