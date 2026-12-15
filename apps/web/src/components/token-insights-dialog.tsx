import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Trash2 } from "lucide-react";

import { MarketTab } from "@/components/token-insights-market";
import { ActivityTab, MarketsTab } from "@/components/token-insights-tables";
import { RwaTab } from "@/components/token-insights-rwa";
import {
  TokenPredictionTab,
  TokenStrategyTab,
} from "@/components/token-trading-tabs";
import {
  OverviewTab,
  Receipt,
  SafetyTab,
  SectionError,
  Summary,
} from "@/components/token-insights-sections";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { buildChartBriefToken } from "@/lib/chart-brief";
import { prepareSeries } from "@/lib/chart";
import { errorMessage } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { runForecast, type ForecastModelId } from "@/lib/prediction";
import type { SignalMode, SignalResolver } from "@/lib/token-signal";
import { chartColorVar } from "@/lib/token-colors";
import { TIMEFRAME_CONFIG, type Timeframe } from "@/lib/timeframes";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type {
  HistorySeries,
  Prediction,
  TokenInsight,
  WatchRule,
} from "@/lib/types";

function LoadingBody() {
  return (
    <div
      role="status"
      aria-label="Loading token insights"
      className="flex flex-col gap-4"
    >
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-56 w-full" />
    </div>
  );
}

function RetryAlert({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-col gap-2">
        {message}
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function TokenInsightsDialog({
  open,
  address,
  timeframe,
  initialTab = "overview",
  alertEvidenceHash = null,
  tokenOrder = [],
  onOpenChange,
  onNavigate,
  loadInsights,
  rules = [],
  strategies = [],
  predictions = [],
  prices = {},
  history = [],
  predictionHistory = [],
  forecastOn = true,
  forecastModel = "monte_carlo_gbm",
  forecastHorizon = 12,
  pending = false,
  onAddStrategy,
  onEditRule,
  onDeleteRule,
  onDeleteStrategy,
  onAddPrediction,
  onDeletePrediction,
  signalMode = "conservative",
  onSignalModeChange = () => {},
  tokenColors = {},
  onRemove,
  resolveSignal,
}: {
  open: boolean;
  address: string | null;
  timeframe: Timeframe;
  initialTab?: string;
  alertEvidenceHash?: string | null;
  tokenOrder?: string[];
  onOpenChange: (open: boolean) => void;
  onNavigate?: (address: string) => void;
  loadInsights: (
    address: string,
    timeframe: Timeframe,
    refresh: boolean,
  ) => Promise<TokenInsight>;
  rules?: WatchRule[];
  strategies?: SavedJsonStrategy[];
  predictions?: Prediction[];
  prices?: Record<string, number | null>;
  history?: HistorySeries[];
  predictionHistory?: HistorySeries[];
  forecastOn?: boolean;
  forecastModel?: ForecastModelId;
  forecastHorizon?: number;
  pending?: boolean;
  onAddStrategy?: () => void;
  onEditRule?: (rule: WatchRule) => void;
  onDeleteRule?: (id: string) => void;
  onDeleteStrategy?: (id: string) => void;
  onAddPrediction?: () => void;
  onDeletePrediction?: (id: string) => void;
  signalMode?: SignalMode;
  onSignalModeChange?: (mode: SignalMode) => void;
  tokenColors?: Record<string, number>;
  onRemove?: (address: string) => void;
  resolveSignal?: SignalResolver;
}) {
  const [data, setData] = useState<TokenInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [tab, setTab] = useState(initialTab);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const forceRefresh = useRef(false);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const index = address ? tokenOrder.indexOf(address) : -1;
  const accentAddress = data?.address ?? address;
  const accentIndex = accentAddress
    ? (tokenColors[accentAddress] ?? tokenOrder.indexOf(accentAddress))
    : -1;
  const accent = accentIndex >= 0 ? chartColorVar(accentIndex) : undefined;
  const previous = index > 0 ? tokenOrder[index - 1] : null;
  const next =
    index >= 0 && index < tokenOrder.length - 1 ? tokenOrder[index + 1] : null;

  const signal = useMemo(() => {
    if (!address) return null;
    const series = history.find((item) => item.address === address);
    if (!series || series.points.length === 0) return null;
    const predictionSeries =
      predictionHistory.find((item) => item.address === address) ?? series;
    const prepared = prepareSeries(
      history,
      {},
      TIMEFRAME_CONFIG[timeframe].windowHours,
    ).find((item) => item.address === address);
    if (!prepared) return null;
    const price = prices[address] ?? prepared.lastPrice;
    if (!(price > 0)) return null;
    const saved = strategies.find((candidate) =>
      candidate.addresses.includes(address),
    );
    const rule = rules.find((candidate) => candidate.address === address);
    const forecastResult = forecastOn
      ? runForecast({
          address,
          points: series.points,
          model: forecastModel,
          horizon: forecastHorizon,
          intervalSecs: TIMEFRAME_CONFIG[timeframe].seconds,
          anchorPrice: price,
          anchorTime: Date.now() / 1_000,
        })
      : null;
    const forecast =
      forecastResult && forecastResult.cone.length > 0 ? forecastResult : null;
    return buildChartBriefToken({
      address,
      symbol: series.symbol,
      name: series.name ?? address,
      fallbackLabel: address,
      price,
      changePct: prepared.lastPct,
      savedStrategy: saved ?? null,
      rule: rule ?? null,
      predictions,
      points: predictionSeries.points,
      forecast,
      forecastModel: forecast ? forecastModel : null,
      forecastHorizon,
      signalMode,
      resolveSignal,
    }).signal;
  }, [
    address,
    history,
    predictionHistory,
    prices,
    strategies,
    rules,
    predictions,
    forecastOn,
    forecastModel,
    forecastHorizon,
    timeframe,
    signalMode,
    resolveSignal,
  ]);

  useEffect(() => {
    setData(null);
    setError(null);
    forceRefresh.current = false;
  }, [address, timeframe]);

  const hasData = data !== null;
  useEffect(() => {
    setTab(initialTab);
  }, [address, initialTab, open, hasData]);

  useEffect(() => {
    if (!open || !address) {
      return;
    }
    let active = true;
    const refresh = forceRefresh.current;
    forceRefresh.current = false;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const result = await loadInsights(address, timeframe, refresh);
        if (active) {
          setData(result);
        }
      } catch (caught) {
        if (active) {
          setError(errorMessage(caught));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [open, address, timeframe, requestId, loadInsights]);

  useEffect(() => {
    if (!open || !onNavigate) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          "input, textarea, select, [contenteditable=true], [role=tab], [role=tablist]",
        )
      ) {
        return;
      }
      if (event.key === "ArrowLeft" && previous) {
        event.preventDefault();
        onNavigate(previous);
      }
      if (event.key === "ArrowRight" && next) {
        event.preventDefault();
        onNavigate(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, previous, next, onNavigate]);

  function refresh() {
    forceRefresh.current = true;
    setRequestId((value) => value + 1);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    swipeStart.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || !onNavigate) {
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) {
      return;
    }
    if (dx < 0 && next) {
      onNavigate(next);
    }
    if (dx > 0 && previous) {
      onNavigate(previous);
    }
  }

  const token = data?.token;
  const title = token?.name ?? token?.symbol ?? "Token insights";
  const pendingDeepTab =
    data === null && !["overview", "strategy", "prediction"].includes(tab);
  const tabs = [
    { value: "overview", label: "Overview" },
    { value: "strategy", label: "Strategy" },
    { value: "prediction", label: "Prediction" },
    ...(data
      ? [
          ...(data.safety || data.holders
            ? [{ value: "safety", label: "Safety" }]
            : []),
          ...(data.market_context ? [{ value: "market", label: "Market" }] : []),
          ...(data.pools.length > 0 || data.errors.pools
            ? [{ value: "pools", label: "Pools" }]
            : []),
          ...(data.traders.length > 0 ||
          data.trades.length > 0 ||
          data.errors.traders ||
          data.errors.trades
            ? [{ value: "activity", label: "Activity" }]
            : []),
          ...(data.rwa ? [{ value: "tokenized", label: "Tokenized stock" }] : []),
        ]
      : []),
  ];

  return (
    <Dialog
      open={open && address !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setData(null);
          setError(null);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="grid h-[min(90vh,860px)] max-h-none grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-visible p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 px-6 pt-6 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle className="truncate">{title}</DialogTitle>
              <div className="flex flex-wrap items-center gap-4">
                <DialogDescription className="font-mono text-xs">
                  {address ? shortAddress(address, 6) : ""} · token insight
                </DialogDescription>
                {index >= 0 ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Previous token"
                      disabled={!previous}
                      onClick={() => previous && onNavigate?.(previous)}
                      className="size-5 rounded-full border-verdict-caution bg-verdict-caution p-0 text-background shadow-sm hover:bg-verdict-caution/90 hover:text-background [&_svg]:size-3"
                    >
                      <ChevronLeft data-icon="inline-start" />
                    </Button>
                    <span
                      aria-label={`Token ${index + 1} of ${tokenOrder.length}`}
                      className="font-mono text-[11px] font-medium text-muted-foreground"
                    >
                      {index + 1}/{tokenOrder.length}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Next token"
                      disabled={!next}
                      onClick={() => next && onNavigate?.(next)}
                      className="size-5 rounded-full border-verdict-caution bg-verdict-caution p-0 text-background shadow-sm hover:bg-verdict-caution/90 hover:text-background [&_svg]:size-3"
                    >
                      <ChevronRight data-icon="inline-start" />
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={refresh}
                disabled={loading || !address}
              >
                <RefreshCw
                  data-icon="inline-start"
                  className={loading ? "animate-spin" : undefined}
                />
                Refresh
              </Button>
              {onRemove ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmOpen(true)}
                  disabled={!address}
                >
                  <Trash2 data-icon="inline-start" />
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </DialogHeader>

        <div className="flex h-full min-h-0 flex-col overflow-hidden">
          {data ? (
            <div className="shrink-0">
              {error ? (
                <div className="px-6 pt-3">
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                </div>
              ) : null}

              <div
                data-testid="token-insights-swipe"
                className="px-6 pt-4"
                style={{ touchAction: "pan-y" }}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  swipeStart.current = null;
                }}
              >
                <Summary data={data} accent={accent} />
              </div>
            </div>
          ) : null}

          {error && !data ? (
            <div className="px-6 pt-4">
              <RetryAlert message={error} onRetry={refresh} />
            </div>
          ) : null}

          <Tabs
            value={tab}
            onValueChange={setTab}
            className="mt-4 flex min-h-0 flex-1 flex-col"
          >
            <TabsList
              variant="line"
              className="mx-6 shrink-0 justify-start overflow-x-auto"
            >
              {tabs.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent
              value="overview"
              className="mt-1 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
            >
              {data ? (
                <OverviewTab data={data} />
              ) : error ? null : (
                <LoadingBody />
              )}
            </TabsContent>

            {pendingDeepTab ? (
              <TabsContent
                value={tab}
                className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
              >
                {error ? null : <LoadingBody />}
              </TabsContent>
            ) : null}

            <TabsContent
              value="strategy"
              className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
            >
              <TokenStrategyTab
                address={address ?? ""}
                rules={rules}
                strategies={strategies}
                prices={prices}
                pending={pending}
                onAdd={onAddStrategy}
                onEdit={onEditRule}
                onStop={onDeleteRule}
                onDeleteStrategy={onDeleteStrategy}
                signal={signal}
                onAddPrediction={onAddPrediction}
                signalMode={signalMode}
                onSignalModeChange={onSignalModeChange}
              />
            </TabsContent>

            <TabsContent
              value="prediction"
              className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
            >
              <TokenPredictionTab
                address={address ?? ""}
                predictions={predictions}
                prices={prices}
                points={
                  history.find((item) => item.address === address)?.points ??
                  []
                }
                predictionPoints={
                  predictionHistory.find((item) => item.address === address)
                    ?.points ??
                  history.find((item) => item.address === address)?.points ??
                  []
                }
                intervalSecs={TIMEFRAME_CONFIG[timeframe].seconds}
                forecastOn={forecastOn}
                forecastModel={forecastModel}
                forecastHorizon={forecastHorizon}
                pending={pending}
                onAdd={onAddPrediction}
                onDelete={onDeletePrediction}
                signal={signal}
                onAddRule={onAddStrategy}
                signalMode={signalMode}
                onSignalModeChange={onSignalModeChange}
              />
            </TabsContent>

            {data ? (
              <>
                {data.safety || data.holders ? (
                  <TabsContent
                    value="safety"
                    className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
                  >
                    <SafetyTab
                      data={data}
                      alertEvidenceHash={alertEvidenceHash}
                    />
                  </TabsContent>
                ) : null}

                {data.market_context ? (
                  <TabsContent
                    value="market"
                    className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
                  >
                    <MarketTab
                      context={data.market_context}
                      error={data.errors.market_context}
                      receipt={data.receipts.market_context}
                    />
                  </TabsContent>
                ) : null}

                {data.pools.length > 0 || data.errors.pools ? (
                  <TabsContent
                    value="pools"
                    className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
                  >
                    <MarketsTab data={data} />
                  </TabsContent>
                ) : null}

                {data.traders.length > 0 ||
                data.trades.length > 0 ||
                data.errors.traders ||
                data.errors.trades ? (
                  <TabsContent
                    value="activity"
                    className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
                  >
                    <ActivityTab data={data} />
                  </TabsContent>
                ) : null}

                {data.rwa ? (
                  <TabsContent
                    value="tokenized"
                    className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
                  >
                    <RwaTab rwa={data.rwa} />
                    <SectionError message={data.errors.rwa} />
                    <Receipt receipt={data.receipts.rwa} className="mt-3" />
                  </TabsContent>
                ) : null}
              </>
            ) : null}
          </Tabs>
        </div>

        <p className="shrink-0 border-t border-border/60 px-6 py-3 font-mono text-[10px] text-muted-foreground">
          Data by CoinGecko API. Verdicts and scores are ThePasar&apos;s, not
          CoinGecko&apos;s.
        </p>
      </DialogContent>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove token?</DialogTitle>
            <DialogDescription>
              {address
                ? `${shortAddress(address, 6)} leaves the watchlist and its chart.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                if (address) onRemove?.(address);
                setConfirmOpen(false);
                onOpenChange(false);
              }}
            >
              Remove token
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
