import { api } from "@/lib/api";
import { localChartBrief } from "@/lib/chart-brief";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type {
  Prediction,
  Recommendations,
  Signal,
  WatchAddress,
  WatchRule,
} from "@/lib/types";

export const DEMO_FARTCOIN = "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump";
export const DEMO_BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
export const DEMO_WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

const CREATED_AT = "2026-12-14T09:00:00.000Z";

export const DEMO_MINTS = [DEMO_FARTCOIN, DEMO_BONK, DEMO_WIF] as const;

const DEMO_ADDRESSES: WatchAddress[] = [
  {
    id: "demo-address-fartcoin",
    address: DEMO_FARTCOIN,
    label: "Fartcoin",
    createdAt: CREATED_AT,
  },
  {
    id: "demo-address-bonk",
    address: DEMO_BONK,
    label: "Bonk",
    createdAt: CREATED_AT,
  },
  {
    id: "demo-address-wif",
    address: DEMO_WIF,
    label: "dogwifhat",
    createdAt: CREATED_AT,
  },
];

const DEMO_RULES: WatchRule[] = [
  {
    id: "demo-rule-fartcoin",
    address: DEMO_FARTCOIN,
    conditions: { metric: "price", operator: "lt", value: 0.18 },
    intervalSecs: 300,
    telegramEnabled: true,
    active: true,
    monitorId: "demo-monitor",
    jev: {
      kind: "strategy",
      model: "jev-1.14.0",
      analyzedAt: 1_766_000_000,
      answer: {
        type: "choice",
        choice: "add",
        confidence: 0.64,
        probabilities: { add: 0.64, wait: 0.22, skip: 0.14 },
      },
    },
    createdAt: CREATED_AT,
  },
];

const DEMO_SIGNALS: Signal[] = [
  {
    id: "demo-signal-fartcoin",
    ruleId: "demo-rule-fartcoin",
    address: DEMO_FARTCOIN,
    snapshot: {
      price: 0.18,
      change_24h: -1.03,
      liquidity_usd: 3_570_045,
      top10_holder_pct: 28.3,
    },
    verdict: "caution",
    reasons: ["Sells outnumber buys over 24h."],
    rationale:
      "Fartcoin crossed the demo price threshold; liquidity and LP-excluded top-10 concentration are shown beside the snapshot.",
    createdAt: CREATED_AT,
  },
];

const DEMO_PREDICTIONS: Prediction[] = [
  {
    id: "demo-prediction-bonk",
    address: DEMO_BONK,
    direction: "up",
    targetPrice: 0.0000026,
    entryPrice: 0.0000019,
    entryAt: CREATED_AT,
    horizonHours: 168,
    note: "Demo call with a defined horizon and target.",
    jev: {
      kind: "prediction",
      model: "jev-1.14.0",
      analyzedAt: 1_766_000_000,
      answer: { type: "noul", noul: 0.62 },
    },
    createdAt: CREATED_AT,
  },
];

const DEMO_STRATEGIES: SavedJsonStrategy[] = [
  {
    id: "demo-strategy",
    name: "EMA trend + liquidity guard",
    addresses: [DEMO_BONK, DEMO_FARTCOIN],
    config: {
      name: "EMA trend + liquidity guard",
      signals: ["ema_cross", "psar_flip"],
      combineMode: "AND",
      filters: ["min_liquidity", "atr_stop"],
      minReserveUsd: 50_000,
    },
    intervalSecs: 300,
    telegramEnabled: true,
    results: [
      {
        address: DEMO_BONK,
        netReturnPct: 8.4,
        winRatePct: 57.1,
        totalTrades: 7,
      },
      {
        address: DEMO_FARTCOIN,
        netReturnPct: -2.1,
        winRatePct: 44.4,
        totalTrades: 9,
      },
    ],
    createdAt: CREATED_AT,
  },
];

const DEMO_RECOMMENDATIONS: Recommendations = {
  items: [
    {
      address: DEMO_FARTCOIN,
      symbol: "FARTCOIN",
      name: "Fartcoin",
      priceUsd: 0.18,
      change24h: -1.03,
      marketCap: 180_000_000,
      sources: ["coingecko"],
      reason: "Deepest demo pool with GT score and LP-excluded holder checks.",
    },
    {
      address: DEMO_BONK,
      symbol: "BONK",
      name: "Bonk",
      priceUsd: 0.0000019,
      change24h: 0.7,
      marketCap: 150_000_000,
      sources: ["coingecko"],
      reason: "Established Solana long-tail token with active pools.",
    },
    {
      address: DEMO_WIF,
      symbol: "WIF",
      name: "dogwifhat",
      priceUsd: 0.1148,
      change24h: 0.6,
      marketCap: 110_000_000,
      sources: ["coingecko"],
      reason: "Liquid Solana token for testing the forecast cone.",
    },
  ],
  sources: { ai: false, coingecko: true },
  generatedAt: 1_766_000_000,
};

function readOnly(): never {
  throw new Error("Demo mode is read-only. Sign in to save changes.");
}

export const demoApi: typeof api = {
  me: async () => ({
    user: { sub: "demo", email: "Demo visitor · read-only" },
  }),
  addresses: async () => ({ addresses: DEMO_ADDRESSES }),
  addAddress: async () => readOnly(),
  deleteAddress: async () => readOnly(),
  scan: async (_token, address) => api.scan(null, address),
  history: async (_token, addresses, timeframe, limit) =>
    api.demoHistory(addresses, timeframe, limit),
  demoHistory: async (addresses, timeframe, limit) =>
    api.demoHistory(addresses, timeframe, limit),
  tokenInsights: async (_token, address, timeframe, refresh) =>
    api.demoInsights(address, timeframe, refresh),
  demoInsights: async (address, timeframe, refresh) =>
    api.demoInsights(address, timeframe, refresh),
  explorerTrending: async () => readOnly(),
  explorerSearch: async () => readOnly(),
  strategyConfigs: async () => ({ configs: DEMO_STRATEGIES }),
  createStrategyConfig: async () => readOnly(),
  deleteStrategyConfig: async () => readOnly(),
  rules: async () => ({ rules: DEMO_RULES }),
  createRule: async () => readOnly(),
  updateRule: async () => readOnly(),
  deleteRule: async () => readOnly(),
  signals: async () => ({ signals: DEMO_SIGNALS }),
  recommendations: async () => DEMO_RECOMMENDATIONS,
  chartBrief: async (_token, input) => localChartBrief(input),
  predictions: async () => ({ predictions: DEMO_PREDICTIONS }),
  previewDecision: async () => readOnly(),
  createPrediction: async () => readOnly(),
  deletePrediction: async () => readOnly(),
  telegramLink: async () => readOnly(),
  telegramTest: async () => readOnly(),
};
