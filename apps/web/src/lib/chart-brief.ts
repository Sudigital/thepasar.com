import { formatUsd } from "@/lib/format";
import {
  FORECAST_MODEL_LABELS,
  type ForecastModelId,
  type ForecastResult,
} from "@/lib/prediction";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import {
  signalFromChartToken,
  type SignalMode,
  type SignalResolver,
} from "@/lib/token-signal";
import { predictionStatus } from "@/lib/trading-view";
import type {
  ChartBrief,
  ChartBriefInput,
  ChartBriefMessage,
  ChartBriefStance,
  ChartBriefToken,
  HistoryPoint,
  Prediction,
  WatchRule,
} from "@/lib/types";

export function buildChartBriefToken(input: {
  address: string;
  symbol?: string | null;
  name?: string | null;
  fallbackLabel?: string;
  price: number;
  changePct: number;
  savedStrategy?: SavedJsonStrategy | null;
  rule?: WatchRule | null;
  predictions: Prediction[];
  points: HistoryPoint[];
  forecast?: ForecastResult | null;
  forecastModel?: ForecastModelId | null;
  forecastHorizon?: number;
  signalMode?: SignalMode;
  resolveSignal?: SignalResolver;
  now?: number;
}): ChartBriefToken {
  const savedResult = input.savedStrategy?.results.find(
    (result) => result.address === input.address,
  );
  const strategy = input.savedStrategy
    ? {
        name: input.savedStrategy.name,
        signals: input.savedStrategy.config.signals,
        filters: input.savedStrategy.config.filters,
        combineMode: input.savedStrategy.config.combineMode,
        netReturnPct: savedResult?.netReturnPct ?? null,
        winRatePct: savedResult?.winRatePct ?? null,
        totalTrades: savedResult?.totalTrades ?? null,
      }
    : input.rule
      ? {
          name: "Threshold rule",
          signals: [],
          filters: [],
          combineMode: "AND" as const,
          netReturnPct: null,
          winRatePct: null,
          totalTrades: null,
        }
      : null;
  const latestPrediction = input.predictions
    .filter((prediction) => prediction.address === input.address)
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt),
    )[0];
  const jevAnswer = latestPrediction?.jev?.answer;
  const forecast =
    input.forecast && input.forecastModel
      ? {
          model: FORECAST_MODEL_LABELS[input.forecastModel],
          horizon: input.forecastHorizon ?? 12,
          expectedMovePct: input.forecast.expectedMovePct,
          regime: input.forecast.regime,
          upPct: input.forecast.nextCandleProb.upPct,
          flatPct: input.forecast.nextCandleProb.flatPct,
          downPct: input.forecast.nextCandleProb.downPct,
        }
      : null;
  const token: ChartBriefToken = {
    address: input.address,
    symbol: input.symbol?.replace(/^\$/, "") ?? "",
    name: input.name ?? input.fallbackLabel ?? "",
    priceLabel: formatUsd(input.price),
    changePct: input.changePct,
    strategy,
    prediction: latestPrediction
      ? {
          direction: latestPrediction.direction,
          targetPrice: latestPrediction.targetPrice,
          horizonHours: latestPrediction.horizonHours,
          status: predictionStatus(
            latestPrediction,
            input.price,
            input.now,
            input.points,
          ),
          jevNoul:
            jevAnswer?.type === "noul"
              ? jevAnswer.noul
              : jevAnswer?.type === "choice"
                ? jevAnswer.confidence
                : null,
        }
      : null,
    forecast,
    signal: null,
  };
  const mode = input.signalMode ?? "conservative";
  return {
    ...token,
    signal: input.resolveSignal
      ? input.resolveSignal(token, mode)
      : signalFromChartToken(token, mode),
  };
}

function stanceFor(token: ChartBriefToken): ChartBriefStance {
  if (token.changePct <= -2 || token.prediction?.status === "Missed") {
    return "reduce-risk";
  }
  if (
    token.strategy ||
    token.prediction?.status === "Open" ||
    Math.abs(token.forecast?.expectedMovePct ?? 0) >= 0.5
  ) {
    return "watch";
  }
  return "no-action";
}

function tokenMessage(token: ChartBriefToken, index: number): ChartBriefMessage {
  const stance: ChartBriefStance = token.signal
    ? token.signal.action === "Buy"
      ? "buy"
      : token.signal.action === "Avoid"
        ? "reduce-risk"
        : "review"
    : stanceFor(token);
  const forecast = token.forecast
    ? `forecast ${token.forecast.expectedMovePct >= 0 ? "+" : ""}${token.forecast.expectedMovePct.toFixed(2)}% (${token.forecast.regime})`
    : "no forecast";
  const strategy = token.strategy ? `strategy ${token.strategy.name}` : "no strategy";
  const prediction = token.prediction
    ? `prediction ${token.prediction.status}`
    : "no prediction";
  return {
    id: `local-${index}`,
    role: "assistant",
    stance,
    tokenAddress: token.address,
    title: `${token.symbol || "Token"} · ${stance}`,
    body: `${token.priceLabel} · chart ${token.changePct >= 0 ? "+" : ""}${token.changePct.toFixed(2)}% · ${forecast} · ${strategy} · ${prediction}${token.signal ? ` · signal ${token.signal.action} ${token.signal.score}` : ""}.`,
    actions: [
      {
        kind: "open_token",
        label: "Open token",
        address: token.address,
      },
      ...(token.strategy
        ? []
        : [
            {
              kind: "add_rule" as const,
              label: "Add rule",
              address: token.address,
            },
          ]),
      ...(token.prediction
        ? []
        : [
            {
              kind: "add_prediction" as const,
              label: "Add prediction",
              address: token.address,
            },
          ]),
    ],
  };
}

export function localChartBrief(input: ChartBriefInput): ChartBrief {
  const movers = input.tokens
    .slice(0, 6)
    .map(
      (token) =>
        `${token.symbol || "Token"} ${token.changePct >= 0 ? "+" : ""}${token.changePct.toFixed(2)}%`,
    )
    .join(" · ");
  return {
    source: "local",
    generatedAt: Math.floor(Date.now() / 1_000),
    messages: [
      {
        id: "local-overall",
        role: "assistant",
        stance: "review",
        tokenAddress: null,
        title: "Local chart summary",
        body: movers
          ? `Visible movers: ${movers}. Local summary because the AI brief is unavailable.`
          : "No visible token snapshot yet.",
        actions: [],
      },
      ...input.tokens.slice(0, 6).map(tokenMessage),
    ],
  };
}
