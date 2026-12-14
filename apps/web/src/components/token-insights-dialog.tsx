import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

import { MarketTab } from "@/components/token-insights-market";
import { ActivityTab, MarketsTab } from "@/components/token-insights-tables";
import { RwaTab } from "@/components/token-insights-rwa";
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
import { errorMessage } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import type { Timeframe } from "@/lib/timeframes";
import type { TokenInsight } from "@/lib/types";

function LoadingBody() {
  return (
    <div className="flex flex-col gap-4">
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
  tokenOrder = [],
  onOpenChange,
  onNavigate,
  loadInsights,
}: {
  open: boolean;
  address: string | null;
  timeframe: Timeframe;
  tokenOrder?: string[];
  onOpenChange: (open: boolean) => void;
  onNavigate?: (address: string) => void;
  loadInsights: (
    address: string,
    timeframe: Timeframe,
    refresh: boolean,
  ) => Promise<TokenInsight>;
}) {
  const [data, setData] = useState<TokenInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [showLatestNews, setShowLatestNews] = useState(false);
  const forceRefresh = useRef(false);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const index = address ? tokenOrder.indexOf(address) : -1;
  const previous = index > 0 ? tokenOrder[index - 1] : null;
  const next =
    index >= 0 && index < tokenOrder.length - 1 ? tokenOrder[index + 1] : null;

  useEffect(() => {
    setData(null);
    setError(null);
    setShowLatestNews(false);
    forceRefresh.current = false;
  }, [address, timeframe]);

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
  const tabs = data
    ? [
        { value: "overview", label: "Overview" },
        ...(data.safety || data.holders ? [{ value: "safety", label: "Safety" }] : []),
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
    : [];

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
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Previous token"
          disabled={!previous}
          onClick={() => previous && onNavigate?.(previous)}
          className="absolute top-1/2 left-1 z-30 -translate-y-1/2 rounded-full border-verdict-caution bg-verdict-caution text-background shadow-sm backdrop-blur hover:bg-verdict-caution/90 hover:text-background lg:-left-12"
        >
          <ChevronLeft data-icon="inline-start" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Next token"
          disabled={!next}
          onClick={() => next && onNavigate?.(next)}
          className="absolute top-1/2 right-1 z-30 -translate-y-1/2 rounded-full border-verdict-caution bg-verdict-caution text-background shadow-sm backdrop-blur hover:bg-verdict-caution/90 hover:text-background lg:-right-12"
        >
          <ChevronRight data-icon="inline-start" />
        </Button>
        <DialogHeader className="shrink-0 px-6 pt-6 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <DialogTitle className="truncate">{title}</DialogTitle>
              <DialogDescription className="font-mono text-xs">
                {address ? shortAddress(address, 6) : ""} · token insight
                {index >= 0 ? ` · ${index + 1} / ${tokenOrder.length}` : ""}
              </DialogDescription>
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
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-0 overflow-hidden">
          {loading && !data ? (
            <div className="h-full overflow-y-auto px-6 py-4">
              <LoadingBody />
            </div>
          ) : null}

          {error && !data ? (
            <div className="px-6 py-4">
              <RetryAlert message={error} onRetry={refresh} />
            </div>
          ) : null}

          {data ? (
            <div className="flex h-full min-h-0 flex-col">
              {error ? (
                <div className="shrink-0 px-6 pt-3">
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                </div>
              ) : null}

              <div
                data-testid="token-insights-swipe"
                className="shrink-0 px-6 pt-4"
                style={{ touchAction: "pan-y" }}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                  swipeStart.current = null;
                }}
              >
                <Summary data={data} />
              </div>

              <Tabs
                defaultValue="overview"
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
                  <OverviewTab
                    data={data}
                    showLatestNews={showLatestNews}
                    onShowLatestNews={() => setShowLatestNews(true)}
                  />
                </TabsContent>

                {data.safety || data.holders ? (
                  <TabsContent
                    value="safety"
                    className="mt-3 min-h-0 flex-1 overflow-y-auto px-6 pb-3"
                  >
                    <SafetyTab data={data} />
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
              </Tabs>
            </div>
          ) : null}
        </div>

        <p className="shrink-0 border-t border-border/60 px-6 py-3 font-mono text-[10px] text-muted-foreground">
          Data by CoinGecko API. Verdicts and scores are ThePasar&apos;s, not
          CoinGecko&apos;s.
        </p>
      </DialogContent>
    </Dialog>
  );
}
