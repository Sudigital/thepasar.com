import type {
  SavedJsonStrategy,
  SaveJsonStrategyInput,
} from "@/lib/saved-strategies";
import type {
  ChartBrief,
  ChartBriefInput,
  ExplorerFeed,
  HistoryResponse,
  JevDecision,
  Prediction,
  PredictionDecisionInput,
  PredictionDirection,
  Recommendations,
  StrategyDecisionInput,
  RuleCondition,
  ScanResult,
  Signal,
  TelegramLink,
  TokenInsight,
  WatchAddress,
  WatchRule,
} from "./types";

export const API_BASE = (
  import.meta.env.VITE_APP_API_URL ?? "http://localhost:8787"
).replace(/\/+$/, "");

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(
  path: string,
  token: string | null,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export const api = {
  me: (token: string | null) =>
    request<{ user: { sub: string; email: string | null } }>("/v1/me", token),

  addresses: (token: string | null) =>
    request<{ addresses: WatchAddress[] }>("/v1/addresses", token),

  addAddress: (token: string | null, input: { address: string; label?: string }) =>
    request<{ address: WatchAddress }>("/v1/addresses", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  deleteAddress: (token: string | null, id: string) =>
    request<{ ok: true }>(`/v1/addresses/${id}`, token, { method: "DELETE" }),

  scan: (token: string | null, address: string) =>
    request<ScanResult>("/v1/scan", token, {
      method: "POST",
      body: JSON.stringify({ address }),
    }),

  history: (
    token: string | null,
    addresses: string[],
    timeframe: "minute" | "hour" | "day",
    limit: number,
  ) =>
    request<HistoryResponse>("/v1/history", token, {
      method: "POST",
      body: JSON.stringify({ addresses, timeframe, limit }),
    }),

  demoHistory: (
    addresses: string[],
    timeframe: "minute" | "hour" | "day",
    limit: number,
  ) =>
    request<HistoryResponse>("/v1/demo/history", null, {
      method: "POST",
      body: JSON.stringify({ addresses, timeframe, limit }),
    }),

  demoInsights: (address: string, timeframe: string, refresh = false) =>
    request<TokenInsight>(
      `/v1/demo/insights/${encodeURIComponent(address)}?timeframe=${encodeURIComponent(
        timeframe,
      )}${refresh ? "&refresh=1" : ""}`,
      null,
    ),

  tokenInsights: (
    token: string | null,
    address: string,
    timeframe: string,
    refresh = false,
  ) =>
    request<TokenInsight>(
      `/v1/tokens/${encodeURIComponent(address)}/insights?timeframe=${encodeURIComponent(
        timeframe,
      )}${refresh ? "&refresh=1" : ""}`,
      token,
    ),

  explorerTrending: (token: string | null, refresh = false) =>
    request<ExplorerFeed>(
      `/v1/explorer/trending${refresh ? "?refresh=1" : ""}`,
      token,
    ),

  explorerSearch: (token: string | null, query: string) =>
    request<ExplorerFeed>(
      `/v1/explorer/search?q=${encodeURIComponent(query)}`,
      token,
    ),

  strategyConfigs: (token: string | null) =>
    request<{ configs: SavedJsonStrategy[] }>("/v1/strategy-configs", token),

  createStrategyConfig: (
    token: string | null,
    input: SaveJsonStrategyInput,
  ) =>
    request<{ config: SavedJsonStrategy }>("/v1/strategy-configs", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  deleteStrategyConfig: (token: string | null, id: string) =>
    request<{ ok: boolean }>(`/v1/strategy-configs/${id}`, token, {
      method: "DELETE",
    }),

  rules: (token: string | null) => request<{ rules: WatchRule[] }>("/v1/rules", token),

  createRule: (
    token: string | null,
    input: {
      address: string;
      conditions: RuleCondition;
      intervalSecs: number;
      telegramEnabled: boolean;
    },
  ) =>
    request<{ rule: WatchRule }>("/v1/rules", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  updateRule: (
    token: string | null,
    id: string,
    input: {
      address: string;
      conditions: RuleCondition;
      intervalSecs: number;
      telegramEnabled: boolean;
    },
  ) =>
    request<{ rule: WatchRule }>(`/v1/rules/${id}`, token, {
      method: "PUT",
      body: JSON.stringify(input),
    }),

  deleteRule: (token: string | null, id: string) =>
    request<{ ok: true }>(`/v1/rules/${id}`, token, { method: "DELETE" }),

  signals: (token: string | null) =>
    request<{ signals: Signal[] }>("/v1/signals", token),

  recommendations: (token: string | null) => request<Recommendations>("/v1/recommendations", token),

  chartBrief: (token: string | null, input: ChartBriefInput) =>
    request<ChartBrief>("/v1/chart-brief", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  predictions: (token: string | null) =>
    request<{ predictions: Prediction[] }>("/v1/predictions", token),

  previewDecision: (
    token: string | null,
    input: StrategyDecisionInput | PredictionDecisionInput,
  ) =>
    request<{ decision: JevDecision }>("/v1/decisions", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  createPrediction: (
    token: string | null,
    input: {
      address: string;
      direction: PredictionDirection;
      targetPrice: number;
      entryPrice?: number;
      horizonHours: number;
      note?: string;
    },
  ) =>
    request<{ prediction: Prediction }>("/v1/predictions", token, {
      method: "POST",
      body: JSON.stringify(input),
    }),

  deletePrediction: (token: string | null, id: string) =>
    request<{ ok: true }>(`/v1/predictions/${id}`, token, {
      method: "DELETE",
    }),

  telegramLink: (token: string | null) =>
    request<TelegramLink>("/v1/telegram/link", token, { method: "POST" }),

  telegramTest: (token: string | null) =>
    request<{ ok: boolean }>("/v1/telegram/test", token, { method: "POST" }),
};
