import type { StrategyConfig } from "@/lib/strategy";

export interface JsonStrategyResult {
  address: string;
  netReturnPct: number;
  winRatePct: number;
  totalTrades: number;
}

export interface SaveJsonStrategyInput {
  name: string;
  config: StrategyConfig;
  addresses: string[];
  intervalSecs: number;
  telegramEnabled: boolean;
  results: JsonStrategyResult[];
}

export interface SavedJsonStrategy extends SaveJsonStrategyInput {
  id: string;
  createdAt: string;
}
