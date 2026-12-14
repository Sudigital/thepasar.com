import type {
  ChartBrief,
  ChartBriefInput,
  ChartBriefMessage,
  ChartBriefStance,
  ChartBriefToken,
} from "@/lib/types";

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
