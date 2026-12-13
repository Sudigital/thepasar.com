export type MarketSnapshot = {
  asset: string;
  currency: string;
  price: number;
  change_24h: number | null;
  market_cap: number | null;
  volume_24h: number | null;
  updated_at: number | null;
};

export type PriceEvaluation = {
  result: boolean;
  snapshot: MarketSnapshot;
};

export type PriceEvaluationInput = {
  asset: string;
  currency: string;
  rule: unknown;
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function evaluatePrice(input: PriceEvaluationInput): Promise<PriceEvaluation> {
  const response = await fetch(`${API_BASE}/api/price/evaluate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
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

  return payload as PriceEvaluation;
}
