import { useMemo, type ReactNode } from "react";

import { TokenSignalCard } from "@/components/token-signal-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { formatDate, formatUsd } from "@/lib/format";
import {
  FORECAST_MODEL_LABELS,
  runForecast,
  type ForecastModelId,
} from "@/lib/prediction";
import {
  FILTER_LABELS,
  SIGNAL_LABELS,
} from "@/lib/strategy";
import {
  horizonLabel,
  intervalLabel,
  predictionStatus,
  ruleConditionLabel,
  ruleTriggered,
} from "@/lib/trading-view";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type { SignalMode } from "@/lib/token-signal";
import type {
  HistoryPoint,
  Prediction,
  TokenSignal,
  WatchRule,
} from "@/lib/types";

function ActionRow({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1" aria-disabled={pending}>
      {children}
    </div>
  );
}

function JevNote({
  decision,
}: {
  decision: WatchRule["jev"] | Prediction["jev"];
}) {
  if (decision?.answer.type === "choice") {
    return (
      <Badge
        variant={
          decision.answer.choice === "skip"
            ? "destructive"
            : decision.answer.choice === "add"
              ? "secondary"
              : "outline"
        }
        title={`${decision.model} · ThePasar JEV pre-save review · ${Object.entries(
          decision.answer.probabilities,
        )
          .map(([key, value]) => `${key} ${Math.round(value * 100)}%`)
          .join(" · ")}`}
      >
        JEV {decision.answer.choice}{" "}
        {Math.round(decision.answer.confidence * 100)}%
      </Badge>
    );
  }
  if (decision?.answer.type === "noul") {
    return (
      <Badge
        variant={
          decision.answer.noul >= 0.6
            ? "secondary"
            : decision.answer.noul >= 0.4
              ? "outline"
              : "destructive"
        }
        title={`${decision.model} · ThePasar JEV pre-save review: probability the call lands`}
      >
        JEV {Math.round(decision.answer.noul * 100)}%
      </Badge>
    );
  }
  return null;
}

export function TokenStrategyTab({
  address,
  rules,
  strategies,
  prices,
  pending,
  onAdd,
  onEdit,
  onStop,
  onDeleteStrategy,
  signal,
  onAddPrediction,
  signalMode,
  onSignalModeChange,
}: {
  address: string;
  rules: WatchRule[];
  strategies: SavedJsonStrategy[];
  prices: Record<string, number | null>;
  pending: boolean;
  onAdd?: () => void;
  onEdit?: (rule: WatchRule) => void;
  onStop?: (id: string) => void;
  onDeleteStrategy?: (id: string) => void;
  signal?: TokenSignal | null;
  onAddPrediction?: () => void;
  signalMode?: SignalMode;
  onSignalModeChange?: (mode: SignalMode) => void;
}) {
  const tokenRules = rules.filter((rule) => rule.address === address);
  const tokenStrategies = strategies.filter((strategy) =>
    strategy.addresses.includes(address),
  );
  const price = prices[address] ?? null;

  return (
    <div className="grid gap-4">
      {signal ? (
        <TokenSignalCard
          signal={signal}
          onAddRule={onAdd}
          onAddPrediction={onAddPrediction}
          mode={signalMode}
          onModeChange={onSignalModeChange}
        />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Threshold rules</p>
          <p className="text-xs text-muted-foreground">
            The monitor checks these while the browser is closed.
          </p>
        </div>
        {onAdd ? (
          <Button type="button" size="sm" variant="outline" onClick={onAdd}>
            Add strategy
          </Button>
        ) : null}
      </div>

      {tokenRules.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No threshold rule for this token</EmptyTitle>
            <EmptyDescription>
              Add a price, 24h change, liquidity, or holder threshold.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-2">
          {tokenRules.map((rule) => {
            const triggered = ruleTriggered(rule, price);
            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 p-3"
              >
                <div className="grid min-w-0 gap-1">
                  <p className="text-sm">{ruleConditionLabel(rule)}</p>
                  <p className="text-xs text-muted-foreground">
                    {intervalLabel(rule.intervalSecs)} · Telegram{" "}
                    {rule.telegramEnabled ? "on" : "off"}
                    {price !== null ? ` · now ${formatUsd(price)}` : ""}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {triggered !== null ? (
                      <Badge variant={triggered ? "destructive" : "outline"}>
                        {triggered ? "Triggered" : "Armed"}
                      </Badge>
                    ) : null}
                    <JevNote decision={rule.jev} />
                  </div>
                </div>
                {onEdit || onStop ? (
                  <ActionRow pending={pending}>
                    {onEdit ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onEdit?.(rule)}
                        disabled={pending}
                      >
                        Edit
                      </Button>
                    ) : null}
                    {onStop ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onStop?.(rule.id)}
                        disabled={pending}
                      >
                        Stop
                      </Button>
                    ) : null}
                  </ActionRow>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <div className="grid gap-2">
        <div>
          <p className="text-sm font-medium">Modular strategies</p>
          <p className="text-xs text-muted-foreground">
            Signal modules and guardrails saved in this token's JSON strategy.
          </p>
        </div>
        {tokenStrategies.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
            No modular strategy for this token. Use Add strategy → JSON to
            combine signals and filters.
          </p>
        ) : (
          <div className="grid gap-2">
            {tokenStrategies.map((strategy) => {
              const result = strategy.results.find(
                (item) => item.address === address,
              );
              return (
                <div
                  key={strategy.id}
                  className="grid gap-2 rounded-lg border border-border/70 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {strategy.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {intervalLabel(strategy.intervalSecs)} · Telegram{" "}
                        {strategy.telegramEnabled ? "on" : "off"}
                      </p>
                    </div>
                    {onDeleteStrategy ? (
                      <ActionRow pending={pending}>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => onDeleteStrategy?.(strategy.id)}
                          disabled={pending}
                        >
                          Delete
                        </Button>
                      </ActionRow>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {strategy.config.signals.map((signal) => (
                      <Badge key={signal} variant="secondary">
                        {SIGNAL_LABELS[signal]}
                      </Badge>
                    ))}
                    <Badge variant="outline">{strategy.config.combineMode}</Badge>
                    {strategy.config.filters.map((filter) => (
                      <Badge key={filter} variant="outline">
                        {FILTER_LABELS[filter]}
                      </Badge>
                    ))}
                  </div>
                  {result ? (
                    <p className="font-mono text-xs text-muted-foreground">
                      Backtest · {result.netReturnPct >= 0 ? "+" : ""}
                      {result.netReturnPct.toFixed(2)}% ·{" "}
                      {result.winRatePct.toFixed(1)}% win ·{" "}
                      {result.totalTrades} trades
                    </p>
                  ) : null}
                  {strategy.addresses.length > 1 ? (
                    <p className="text-xs text-muted-foreground">
                      Applies to {strategy.addresses.length} tokens; Delete
                      removes it from all of them.
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function TokenPredictionTab({
  address,
  predictions,
  prices,
  points,
  predictionPoints,
  intervalSecs,
  forecastOn,
  forecastModel,
  forecastHorizon,
  pending,
  onAdd,
  onDelete,
  signal,
  onAddRule,
  signalMode,
  onSignalModeChange,
}: {
  address: string;
  predictions: Prediction[];
  prices: Record<string, number | null>;
  points: HistoryPoint[];
  predictionPoints?: HistoryPoint[];
  intervalSecs: number;
  forecastOn: boolean;
  forecastModel: ForecastModelId;
  forecastHorizon: number;
  pending: boolean;
  onAdd?: () => void;
  onDelete?: (id: string) => void;
  signal?: TokenSignal | null;
  onAddRule?: () => void;
  signalMode?: SignalMode;
  onSignalModeChange?: (mode: SignalMode) => void;
}) {
  const price = prices[address] ?? null;
  const forecast = useMemo(
    () =>
      forecastOn
        ? runForecast({
            address,
            points,
            model: forecastModel,
            horizon: forecastHorizon,
            intervalSecs,
            anchorPrice: price,
            anchorTime: price !== null ? Date.now() / 1_000 : null,
          })
        : null,
    [
      address,
      points,
      intervalSecs,
      forecastOn,
      forecastModel,
      forecastHorizon,
      price,
    ],
  );
  const tokenPredictions = predictions.filter(
    (prediction) => prediction.address === address,
  );
  const outcomePoints = predictionPoints ?? points;

  return (
    <div className="grid gap-4">
      {signal ? (
        <TokenSignalCard
          signal={signal}
          onAddRule={onAddRule}
          onAddPrediction={onAdd}
          mode={signalMode}
          onModeChange={onSignalModeChange}
        />
      ) : null}
      <div className="grid gap-2">
        <p className="text-sm font-medium">Chart forecast</p>
        {!forecastOn ? (
          <p className="rounded-lg border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
            The chart forecast overlay is off. Turn it on from the Forecast
            button on the chart.
          </p>
        ) : !forecast || forecast.cone.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
            {forecast?.note ??
              "No closed candles for this token and timeframe yet."}
          </p>
        ) : (
          <div className="grid gap-1 rounded-lg border border-border/70 p-3">
            <p className="text-sm font-medium">
              {FORECAST_MODEL_LABELS[forecastModel]} · {forecastHorizon} candles
            </p>
            <p className="text-xs text-muted-foreground">
              Expected{" "}
              <span
                className={
                  forecast.expectedMovePct >= 0
                    ? "text-verdict-ok"
                    : "text-verdict-avoid"
                }
              >
                {forecast.expectedMovePct >= 0 ? "+" : ""}
                {forecast.expectedMovePct.toFixed(2)}%
              </span>{" "}
              · {forecast.regime.replace("_", " ").toLowerCase()} · next candle
              up {forecast.nextCandleProb.upPct}% / flat{" "}
              {forecast.nextCandleProb.flatPct}% / down{" "}
              {forecast.nextCandleProb.downPct}%
            </p>
            {forecast.note ? (
              <p className="text-xs text-muted-foreground">{forecast.note}</p>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Manual predictions</p>
          <p className="text-xs text-muted-foreground">
            Your saved price calls for this token.
          </p>
        </div>
        {onAdd ? (
          <Button type="button" size="sm" variant="outline" onClick={onAdd}>
            Add prediction
          </Button>
        ) : null}
      </div>

      {tokenPredictions.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No prediction for this token</EmptyTitle>
            <EmptyDescription>
              Save a direction, target, and horizon to track the call.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-2">
          {tokenPredictions.map((prediction) => {
            const status = predictionStatus(
              prediction,
              price,
              undefined,
              outcomePoints,
            );
            return (
              <div
                key={prediction.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 p-3"
              >
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge
                      variant={
                        prediction.direction === "up"
                          ? "secondary"
                          : "outline"
                      }
                    >
                      {prediction.direction === "up" ? "Up" : "Down"}
                    </Badge>
                    <span className="font-mono text-sm">
                      {formatUsd(prediction.targetPrice)}
                    </span>
                    <Badge
                      variant={
                        status === "Hit"
                          ? "secondary"
                          : status === "Missed" || status === "Invalid"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {horizonLabel(prediction.horizonHours)} · added{" "}
                    {formatDate(prediction.createdAt)}
                    {prediction.entryPrice != null
                      ? ` · entry ${formatUsd(prediction.entryPrice)}`
                      : ""}
                    {price !== null ? ` · now ${formatUsd(price)}` : ""}
                  </p>
                  {prediction.note ? (
                    <p className="text-xs text-muted-foreground">
                      {prediction.note}
                    </p>
                  ) : null}
                  <JevNote decision={prediction.jev} />
                </div>
                {onDelete ? (
                  <ActionRow pending={pending}>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onDelete?.(prediction.id)}
                      disabled={pending}
                    >
                      Delete
                    </Button>
                  </ActionRow>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
