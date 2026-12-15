import type { User } from "@privy-io/react-auth";
import { usePrivy } from "@privy-io/react-auth";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { ExplorerView } from "@/components/explorer-view";
import { PredictionDialog } from "@/components/prediction-dialog";
import type { CreatePredictionInput } from "@/components/prediction-form";
import { ManageSheet, type ManageTab } from "@/components/manage-sheet";
import type { CreateRuleInput } from "@/components/rule-form";
import { PriceChart } from "@/components/price-chart";
import { SignIn } from "@/components/sign-in";
import { StrategyDialog } from "@/components/strategy-dialog";
import { TelegramCard } from "@/components/telegram-card";
import { TokenDialog } from "@/components/token-dialog";
import { TokenInsightsDialog } from "@/components/token-insights-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { api as liveApi } from "@/lib/api";
import { MAX_CHART_TOKENS, watchlistLabels } from "@/lib/chart";
import { buildDeepLink, parseDeepLink, type ShareView } from "@/lib/deep-link";
import { DEMO_MINTS, demoApi } from "@/lib/demo";
import { errorMessage } from "@/lib/errors";
import type { ForecastModelId } from "@/lib/prediction";
import {
  mergePredictionHistory,
  predictionHistoryPlan,
} from "@/lib/prediction-history";
import { readSignalMode, saveSignalMode } from "@/lib/signal-mode";
import type { SignalMode } from "@/lib/token-signal";
import { useSignalResolver } from "@/lib/use-signal-resolver";
import {
  assignTokenColors,
  readTokenColors,
  saveTokenColors,
  type TokenColors,
} from "@/lib/token-colors";
import type {
  SavedJsonStrategy,
  SaveJsonStrategyInput,
} from "@/lib/saved-strategies";
import { aggregateSeries, TIMEFRAME_CONFIG, type Timeframe } from "@/lib/timeframes";
import { useLivePrices } from "@/lib/use-live-prices";
import type {
  ChartBriefInput,
  HistorySeries,
  TokenMeta,
  Prediction,
  ScanResult,
  Signal,
  WatchAddress,
  WatchRule,
} from "@/lib/types";

export const PRIVY_READY_TIMEOUT_MS = 10_000;

export default function App() {
  const { ready, authenticated, login, logout, user, getAccessToken } = usePrivy();
  const [initTimedOut, setInitTimedOut] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    if (ready) {
      setInitTimedOut(false);
      return;
    }
    const timer = window.setTimeout(
      () => setInitTimedOut(true),
      PRIVY_READY_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (demo) {
    return (
      <Dashboard
        user={null}
        onLogout={() => setDemo(false)}
        getToken={async () => null}
        client={demoApi}
        demo
      />
    );
  }
  if (!ready) {
    return initTimedOut ? <InitProblem /> : <Loading />;
  }
  if (!authenticated) {
    return <SignIn onLogin={login} onDemo={() => setDemo(true)} />;
  }
  return <Dashboard user={user} onLogout={logout} getToken={getAccessToken} />;
}

function Dashboard({
  user,
  onLogout,
  getToken,
  client = liveApi,
  demo = false,
}: {
  user: User | null;
  onLogout: () => void;
  getToken: () => Promise<string | null>;
  client?: typeof liveApi;
  demo?: boolean;
}) {
  const api = client;
  const [addresses, setAddresses] = useState<WatchAddress[]>([]);
  const [tokenColors, setTokenColors] = useState<TokenColors>(() =>
    readTokenColors(),
  );
  const [rules, setRules] = useState<WatchRule[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanAddress, setScanAddress] = useState("");
  const [telegramUrl, setTelegramUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanPending, setScanPending] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [insightAddress, setInsightAddress] = useState<string | null>(null);
  const [insightInitialTab, setInsightInitialTab] = useState("overview");
  const [linkedEvidence, setLinkedEvidence] = useState<{
    address: string;
    hash: string;
  } | null>(null);
  const deepLinkApplied = useRef(false);
  const [jsonStrategies, setJsonStrategies] = useState<SavedJsonStrategy[]>([]);
  const [strategyOpen, setStrategyOpen] = useState(false);
  const [predictionOpen, setPredictionOpen] = useState(false);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [forecastOn, setForecastOn] = useState(true);
  const [forecastModel, setForecastModel] =
    useState<ForecastModelId>("monte_carlo_gbm");
  const [forecastHorizon, setForecastHorizon] = useState(12);
  const [strategyInitialAddress, setStrategyInitialAddress] = useState<
    string | null
  >(null);
  const [strategyEditingRule, setStrategyEditingRule] =
    useState<WatchRule | null>(null);
  const [predictionInitialAddress, setPredictionInitialAddress] = useState<
    string | null
  >(null);
  const [timeframe, setTimeframe] = useState<Timeframe>("1m");
  const [chartInfoOpen, setChartInfoOpen] = useState(true);
  const [signalMode, setSignalMode] = useState<SignalMode>(() =>
    readSignalMode(),
  );
  const resolveSignal = useSignalResolver();
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [telegramTestStatus, setTelegramTestStatus] = useState<string | null>(
    null,
  );
  const [manageOpen, setManageOpen] = useState(false);
  const [manageTab, setManageTab] = useState<ManageTab>("watchlist");
  const [history, setHistory] = useState<HistorySeries[]>([]);
  const [predictionHistory, setPredictionHistory] = useState<HistorySeries[]>([]);
  const [historyPending, setHistoryPending] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  function applySurface(view: ShareView) {
    if (view === "radar") {
      if (!demo) setExplorerOpen(true);
      return;
    }
    if (view === "chart") {
      setManageOpen(false);
      setExplorerOpen(false);
      return;
    }
    setExplorerOpen(false);
    setManageTab(view);
    setManageOpen(true);
  }

  useEffect(() => {
    if (!deepLinkApplied.current) {
      return;
    }
    const search = insightAddress
      ? buildDeepLink({
          address: insightAddress,
          tab: insightInitialTab === "safety" ? "safety" : "overview",
          evidenceHash:
            linkedEvidence?.address === insightAddress
              ? linkedEvidence.hash
              : null,
        })
      : buildDeepLink({
          view: explorerOpen ? "radar" : manageOpen ? manageTab : "chart",
        });
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${search}`,
    );
  }, [
    insightAddress,
    insightInitialTab,
    linkedEvidence,
    explorerOpen,
    manageOpen,
    manageTab,
  ]);

  useEffect(() => {
    if (deepLinkApplied.current) {
      return;
    }
    deepLinkApplied.current = true;
    const result = parseDeepLink(window.location.search);
    if (result.kind === "none") {
      return;
    }
    if (result.kind === "surface") {
      applySurface(result.view);
      return;
    }
    if (result.kind === "invalid") {
      setError(result.message);
      return;
    }
    if (
      demo &&
      !(DEMO_MINTS as readonly string[]).includes(result.address)
    ) {
      setError("That token is not available in read-only demo.");
      return;
    }
    setError(null);
    setInsightInitialTab(result.tab);
    setInsightAddress(result.address);
    setLinkedEvidence(
      result.evidenceHash
        ? { address: result.address, hash: result.evidenceHash }
        : null,
    );
    if (!demo) {
      setExplorerOpen(true);
    }
  }, [demo]);

  async function handleSaveJsonStrategy(input: SaveJsonStrategyInput) {
    const token = await requireToken();
    const { config } = await api.createStrategyConfig(token, input);
    setJsonStrategies((previous) => [config, ...previous]);
    closeStrategyForm();
  }

  function openStrategyForm(address?: string | null, rule?: WatchRule | null) {
    setStrategyInitialAddress(address ?? null);
    setStrategyEditingRule(rule ?? null);
    setStrategyOpen(true);
  }

  function closeStrategyForm() {
    setStrategyOpen(false);
    setStrategyInitialAddress(null);
    setStrategyEditingRule(null);
  }

  function openPredictionForm(address?: string | null) {
    setPredictionInitialAddress(address ?? null);
    setPredictionOpen(true);
  }

  function closePredictionForm() {
    setPredictionOpen(false);
    setPredictionInitialAddress(null);
  }

  async function handleDeleteJsonStrategy(id: string) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      await api.deleteStrategyConfig(token, id);
      setJsonStrategies((previous) =>
        previous.filter((item) => item.id !== id),
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  const requireToken = useCallback(async () => {
    if (demo) {
      return "demo";
    }
    const token = await getToken();
    if (!token) {
      throw new Error("Session expired. Sign in again.");
    }
    return token;
  }, [getToken, demo]);

  const loadTokenInsights = useCallback(
    async (address: string, window: Timeframe, refresh: boolean) => {
      const token = await requireToken();
      return api.tokenInsights(token, address, window, refresh);
    },
    [requireToken],
  );

  const loadExplorerTrending = useCallback(
    async (refresh = false) => {
      const token = await requireToken();
      return api.explorerTrending(token, refresh);
    },
    [requireToken],
  );

  const loadExplorerSearch = useCallback(
    async (query: string) => {
      const token = await requireToken();
      return api.explorerSearch(token, query);
    },
    [requireToken],
  );

  const updateSignalMode = useCallback((mode: SignalMode) => {
    setSignalMode(mode);
    saveSignalMode(mode);
  }, []);

  const loadChartBrief = useCallback(
    async (input: ChartBriefInput) => {
      const token = await requireToken();
      return api.chartBrief(token, input);
    },
    [requireToken],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const token = await requireToken();
        const data = await api.strategyConfigs(token);
        if (active) setJsonStrategies(data.configs);
      } catch (caught) {
        if (active) {
          setJsonStrategies([]);
          setError(errorMessage(caught));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [requireToken]);

  const loadStrategyHistory = useCallback(
    async (address: string) => {
      const token = await requireToken();
      const result = await api.history(token, [address], "hour", 24);
      return result.series[0]?.points ?? [];
    },
    [requireToken],
  );

  const loadBacktestHistory = useCallback(
    async (address: string) => {
      const token = await requireToken();
      const result = await api.history(token, [address], "hour", 168);
      const series = result.series[0];
      return {
        points: series?.points ?? [],
        reserveUsd: series?.reserve_usd ?? null,
        poolAgeHours: series?.pool_age_hours ?? null,
        recentBuyRatio: series?.recent_buy_ratio ?? null,
      };
    },
    [requireToken],
  );

  const live = useLivePrices(
    addresses.slice(0, MAX_CHART_TOKENS).map((item) => item.address),
    requireToken,
    !demo,
  );

  const load = useCallback(async () => {
    const token = await requireToken();
    await api.me(token);
    const [addressRows, ruleRows, signalRows, predictionRows] =
      await Promise.all([
        api.addresses(token),
        api.rules(token),
        api.signals(token),
        api.predictions(token),
      ]);
    setAddresses(addressRows.addresses);
    setRules(ruleRows.rules);
    setSignals(signalRows.signals);
    setPredictions(predictionRows.predictions);
  }, [requireToken]);

  useEffect(() => {
    const next = assignTokenColors(
      addresses.map((item) => item.address),
      tokenColors,
    );
    if (JSON.stringify(next) !== JSON.stringify(tokenColors)) {
      setTokenColors(next);
      saveTokenColors(next);
    }
  }, [addresses, tokenColors]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await load();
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
  }, [load]);

  useEffect(() => {
    if (addresses.length === 0) {
      setHistory([]);
      setHistoryError(null);
      setHistoryPending(false);
      return;
    }

    let active = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    const config = TIMEFRAME_CONFIG[timeframe];

    const loadHistory = async () => {
      if (!active) {
        return;
      }
      setHistoryPending(true);
      setHistoryError(null);
      try {
        const token = await requireToken();
        const result = await api.history(
          token,
          addresses.slice(0, MAX_CHART_TOKENS).map((item) => item.address),
          config.api,
          config.limit,
        );
        if (!active) {
          return;
        }
        setHistory(
          config.aggregate > 1
            ? aggregateSeries(result.series, config.aggregate)
            : result.series,
        );
        if (result.errors.length > 0) {
          setHistoryError(
            `${result.errors.length} token${
              result.errors.length === 1 ? "" : "s"
            } have no chart data yet.`,
          );
        }
      } catch (caught) {
        if (active) {
          setHistoryError(errorMessage(caught));
        }
      } finally {
        if (active) {
          setHistoryPending(false);
        }
      }
    };

    void loadHistory();
    timer = setInterval(() => {
      void loadHistory();
    }, 60_000);

    return () => {
      active = false;
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [addresses, timeframe, requireToken]);

  useEffect(() => {
    if (predictions.length === 0) {
      setPredictionHistory([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const token = await requireToken();
        const plan = predictionHistoryPlan(predictions, Date.now() / 1_000);
        const tasks: Array<
          Promise<{ kind: "hour" | "day"; series: HistorySeries[] }>
        > = [];
        for (const chunk of plan.chunks) {
          if (plan.hourlyLimit !== null) {
            tasks.push(
              api
                .history(token, chunk, "hour", plan.hourlyLimit)
                .then((result) => ({
                  kind: "hour" as const,
                  series: result.series,
                })),
            );
          }
          if (plan.dailyLimit !== null) {
            tasks.push(
              api
                .history(token, chunk, "day", plan.dailyLimit)
                .then((result) => ({
                  kind: "day" as const,
                  series: result.series,
                })),
            );
          }
        }
        const results = await Promise.all(tasks);
        if (!active) {
          return;
        }
        setPredictionHistory(
          mergePredictionHistory(
            results
              .filter((item) => item.kind === "hour")
              .flatMap((item) => item.series),
            results
              .filter((item) => item.kind === "day")
              .flatMap((item) => item.series),
            plan.chunks.flat(),
          ),
        );
      } catch {
        if (active) {
          setPredictionHistory([]);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [predictions, requireToken]);

  const chartLabels = useMemo(() => watchlistLabels(addresses), [addresses]);
  const tokenOrder = useMemo(
    () => addresses.map((item) => item.address),
    [addresses],
  );
  const watchedAddresses = useMemo(
    () => new Set(tokenOrder),
    [tokenOrder],
  );
  const insightTokenOrder = useMemo(
    () =>
      insightAddress && !tokenOrder.includes(insightAddress)
        ? [insightAddress]
        : tokenOrder,
    [insightAddress, tokenOrder],
  );
  const latestPrices = useMemo(() => {
    const prices: Record<string, number | null> = {};
    for (const item of predictionHistory) {
      prices[item.address] = item.points.at(-1)?.close ?? null;
    }
    for (const item of history) {
      prices[item.address] = item.points.at(-1)?.close ?? null;
    }
    for (const [address, livePrice] of Object.entries(live.prices)) {
      prices[address] = livePrice.price;
    }
    return prices;
  }, [history, predictionHistory, live.prices]);

  const predictionStatusHistory = useMemo(() => {
    if (predictionHistory.length === 0) {
      return history;
    }
    const covered = new Set(predictionHistory.map((item) => item.address));
    return [
      ...predictionHistory,
      ...history.filter((item) => !covered.has(item.address)),
    ];
  }, [history, predictionHistory]);

  const tokenMeta = useMemo(() => {
    const map: Record<string, TokenMeta> = {};
    for (const item of addresses) {
      map[item.address] = { name: item.label ?? null, symbol: null, image: null };
    }
    for (const item of history) {
      map[item.address] = {
        name: item.name ?? map[item.address]?.name ?? null,
        symbol: item.symbol ?? null,
        image: item.image ?? null,
      };
    }
    return map;
  }, [addresses, history]);


  async function handleScan(address: string) {
    const value = address.trim();
    if (!value) {
      return;
    }
    setScanPending(true);
    setError(null);
    try {
      const token = await requireToken();
      setScanResult(await api.scan(token, value));
      setScanAddress(value);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setScanPending(false);
    }
  }

  function handleScanSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleScan(scanAddress);
  }

  async function handleAdd(input: string[]) {
    const unique = [...new Set(input)];
    const existing = new Set(addresses.map((item) => item.address));
    const fresh = unique.filter((address) => !existing.has(address));
    const remaining = Math.max(0, MAX_CHART_TOKENS - addresses.length);
    if (fresh.length > remaining) {
      setError(
        `The chart supports ${MAX_CHART_TOKENS} tokens. Remove one before adding more.`,
      );
      return;
    }
    const mints = fresh;
    if (mints.length === 0) {
      return;
    }

    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      const results = await Promise.allSettled(
        mints.map((address) => api.addAddress(token, { address })),
      );
      const failed = results.filter(
        (result): result is PromiseRejectedResult =>
          result.status === "rejected",
      );
      await load();
      if (failed.length > 0) {
        setError(
          `${failed.length} of ${mints.length} token${
            mints.length === 1 ? "" : "s"
          } could not be added: ${errorMessage(failed[0].reason)}`,
        );
      }
      if (mints.length === 1 && failed.length === 0) {
        await handleScan(mints[0]);
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleCreateRule(input: CreateRuleInput) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      const targets =
        input.addresses && input.addresses.length > 0
          ? input.addresses
          : [input.address];
      const results = await Promise.all(
        targets.map((address) =>
          api.createRule(token, {
            address,
            conditions: input.conditions,
            intervalSecs: input.intervalSecs,
            telegramEnabled: input.telegramEnabled,
          }),
        ),
      );
      setRules((current) => [
        ...results.map((result) => result.rule),
        ...current,
      ]);
      closeStrategyForm();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function previewStrategy(input: CreateRuleInput) {
    const token = await requireToken();
    const { decision } = await api.previewDecision(token, {
      kind: "strategy",
      address: input.address,
      conditions: input.conditions,
      intervalSecs: input.intervalSecs,
    });
    return decision;
  }

  async function previewPrediction(input: CreatePredictionInput) {
    const token = await requireToken();
    const { decision } = await api.previewDecision(token, {
      kind: "prediction",
      address: input.address,
      direction: input.direction,
      targetPrice: input.targetPrice,
      horizonHours: input.horizonHours,
    });
    return decision;
  }

  async function handleCreatePrediction(input: CreatePredictionInput) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      const { prediction } = await api.createPrediction(token, input);
      setPredictions((current) => [prediction, ...current]);
      closePredictionForm();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleUpdateRule(id: string, input: CreateRuleInput) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      const { rule: updatedRule } = await api.updateRule(token, id, input);
      setRules((current) =>
        current.map((rule) => (rule.id === updatedRule.id ? updatedRule : rule)),
      );
      closeStrategyForm();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleDeleteRule(id: string) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      await api.deleteRule(token, id);
      setRules((current) => current.filter((rule) => rule.id !== id));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleDeletePrediction(id: string) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      await api.deletePrediction(token, id);
      setPredictions((current) =>
        current.filter((prediction) => prediction.id !== id),
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleDeleteAddress(id: string) {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      await api.deleteAddress(token, id);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleTelegram() {
    setActionPending(true);
    setError(null);
    try {
      const token = await requireToken();
      const link = await api.telegramLink(token);
      setTelegramUrl(link.url);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  async function handleTelegramTest() {
    setActionPending(true);
    setTelegramTestStatus(null);
    try {
      const token = await requireToken();
      await api.telegramTest(token);
      setTelegramTestStatus("Test alert sent. Check Telegram.");
    } catch (caught) {
      setTelegramTestStatus(errorMessage(caught));
    } finally {
      setActionPending(false);
    }
  }

  function handleWatch() {
    if (!scanResult) {
      return;
    }
    void handleAdd([scanResult.evidence.address]);
  }

  const identity = demo
    ? "Demo · read-only"
    : (user?.email?.address ?? user?.wallet?.address ?? "Signed in");

  function openManage(tab: ManageTab) {
    setExplorerOpen(false);
    setManageTab(tab);
    setManageOpen(true);
  }

  function showChart() {
    setManageOpen(false);
    setExplorerOpen(false);
  }

  function openExplorer() {
    setManageOpen(false);
    setExplorerOpen(true);
  }

  return (
    <SidebarProvider defaultOpen={false} className="h-svh overflow-hidden">
      <AppSidebar
        identity={identity}
        activeTab={manageOpen ? manageTab : null}
        explorerOpen={explorerOpen}
        signalCount={signals.length}
        onOverview={showChart}
        onExplorer={demo ? undefined : openExplorer}
        onNavigate={openManage}
        onAddToken={() => setTokenOpen(true)}
        onAddStrategy={() => openStrategyForm()}
        onAddPrediction={() => openPredictionForm()}
        onTelegram={() => setTelegramOpen(true)}
        onLogout={onLogout}
        readOnly={demo}
      />
      <SidebarInset className="h-svh overflow-hidden">
        <div className="relative h-svh w-full overflow-hidden">
          {explorerOpen && !demo ? (
            <ExplorerView
              loadTrending={loadExplorerTrending}
              loadSearch={loadExplorerSearch}
              onDeepDive={setInsightAddress}
              onWatch={(address) => void handleAdd([address])}
              watched={watchedAddresses}
              onOpenChart={showChart}
              watchPending={actionPending}
            />
          ) : (
          <PriceChart
            series={history}
            labels={chartLabels}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            loading={loading}
            refreshing={historyPending}
            error={error}
            note={historyError}
            strategies={rules}
            jsonStrategies={jsonStrategies}
            predictions={predictions}
            predictionHistory={predictionHistory}
            colors={tokenColors}
            forecastOn={forecastOn}
            forecastModel={forecastModel}
            forecastHorizon={forecastHorizon}
            onForecastOnChange={setForecastOn}
            onForecastModelChange={setForecastModel}
            onForecastHorizonChange={setForecastHorizon}
            livePrices={live.prices}
            liveConnected={live.connected}
            infoOpen={chartInfoOpen}
            onInfoOpenChange={setChartInfoOpen}
            onSelectToken={setInsightAddress}
            loadBrief={loadChartBrief}
            onAddRule={
              demo ? undefined : (address) => openStrategyForm(address)
            }
            onAddPrediction={
              demo ? undefined : (address) => openPredictionForm(address)
            }
            signalMode={signalMode}
            onSignalModeChange={updateSignalMode}
            resolveSignal={resolveSignal}
            readOnly={demo}
          />
          )}
          <SidebarTrigger className="absolute top-3 left-3 z-30 bg-background/90 backdrop-blur" />
        </div>
      </SidebarInset>
      <Dialog open={telegramOpen} onOpenChange={setTelegramOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Telegram alerts</DialogTitle>
            <DialogDescription>
              Link your chat once. Strategy and watch-rule alerts then arrive in Telegram.
            </DialogDescription>
          </DialogHeader>
          <TelegramCard
            onLink={() => void handleTelegram()}
            onTest={() => void handleTelegramTest()}
            url={telegramUrl}
            pending={actionPending}
            readOnly={demo}
            testStatus={telegramTestStatus}
          />
        </DialogContent>
      </Dialog>

      <ManageSheet
        open={manageOpen}
        onOpenChange={setManageOpen}
        tab={manageTab}
        onTabChange={setManageTab}
        addresses={addresses}
        loading={loading}
        signals={signals}
        rules={rules}
        jsonStrategies={jsonStrategies}
        onDeleteJsonStrategy={(id) => void handleDeleteJsonStrategy(id)}
        predictions={predictions}
        prices={latestPrices}
        meta={tokenMeta}
        history={predictionStatusHistory}
        pending={actionPending}
        scanAddress={scanAddress}
        onScanAddressChange={setScanAddress}
        scanPending={scanPending}
        scanResult={scanResult}
        onScanSubmit={handleScanSubmit}
        onScan={handleScan}
        onWatch={handleWatch}
        onDeleteAddress={(id) => void handleDeleteAddress(id)}
        onDeleteRule={(id) => void handleDeleteRule(id)}
        onAddStrategy={() => openStrategyForm()}
        onAddPrediction={() => openPredictionForm()}
        readOnly={demo}
      />

      <TokenDialog
        open={tokenOpen}
        onOpenChange={setTokenOpen}
        addresses={addresses}
        pending={actionPending}
        onAdd={(address) => void handleAdd([address])}
        onPaste={async (mints) => {
          await handleAdd(mints);
          setTokenOpen(false);
        }}
        onRemove={(id) => void handleDeleteAddress(id)}
        loadRecommendations={async () => {
          const token = await requireToken();
          return api.recommendations(token);
        }}
        readOnly={demo}
      />
      <TokenInsightsDialog
        open={insightAddress !== null}
        address={insightAddress}
        timeframe={timeframe}
        initialTab={insightInitialTab}
        alertEvidenceHash={
          insightAddress && linkedEvidence?.address === insightAddress
            ? linkedEvidence.hash
            : null
        }
        tokenOrder={insightTokenOrder}
        tokenColors={tokenColors}
        onRemove={
          !demo && insightAddress && watchedAddresses.has(insightAddress)
            ? (address) => {
                const item = addresses.find(
                  (candidate) => candidate.address === address,
                );
                if (item) void handleDeleteAddress(item.id);
              }
            : undefined
        }
        onOpenChange={(open) => {
          if (!open) {
            setInsightAddress(null);
            setInsightInitialTab("overview");
            setLinkedEvidence(null);
          }
        }}
        onNavigate={setInsightAddress}
        loadInsights={loadTokenInsights}
        rules={rules}
        strategies={jsonStrategies}
        predictions={predictions}
        prices={latestPrices}
        history={history}
        predictionHistory={predictionStatusHistory}
        forecastOn={forecastOn}
        forecastModel={forecastModel}
        forecastHorizon={forecastHorizon}
        pending={actionPending}
        onAddStrategy={
          demo ? undefined : () => openStrategyForm(insightAddress)
        }
        onEditRule={
          demo ? undefined : (rule) => openStrategyForm(rule.address, rule)
        }
        onDeleteRule={demo ? undefined : (id) => void handleDeleteRule(id)}
        onDeleteStrategy={
          demo ? undefined : (id) => void handleDeleteJsonStrategy(id)
        }
        onAddPrediction={
          demo ? undefined : () => openPredictionForm(insightAddress)
        }
        onDeletePrediction={
          demo ? undefined : (id) => void handleDeletePrediction(id)
        }
        signalMode={signalMode}
        onSignalModeChange={updateSignalMode}
        resolveSignal={resolveSignal}
      />
      <StrategyDialog
        open={strategyOpen}
        onOpenChange={(open) => {
          if (open) {
            setStrategyOpen(true);
          } else {
            closeStrategyForm();
          }
        }}
        initialAddress={strategyInitialAddress}
        editingRule={strategyEditingRule}
        addresses={addresses}
        rules={rules}
        meta={tokenMeta}
        onCreate={handleCreateRule}
        onUpdate={handleUpdateRule}
        onDelete={(id) => void handleDeleteRule(id)}
        onPreview={previewStrategy}
        loadHistory={loadStrategyHistory}
        loadBacktestHistory={loadBacktestHistory}
        savedJsonStrategies={jsonStrategies}
        onSaveJsonStrategy={handleSaveJsonStrategy}
        onDeleteJsonStrategy={handleDeleteJsonStrategy}
        pending={actionPending}
      />
      <PredictionDialog
        open={predictionOpen}
        onOpenChange={(open) => {
          if (open) {
            setPredictionOpen(true);
          } else {
            closePredictionForm();
          }
        }}
        initialAddress={predictionInitialAddress}
        addresses={addresses}
        prices={latestPrices}
        meta={tokenMeta}
        onCreate={handleCreatePrediction}
        onPreview={previewPrediction}
        pending={actionPending}
      />
    </SidebarProvider>
  );
}

function Loading() {
  return (
    <main className="grid min-h-screen place-items-center">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Opening Pasar Watch…
      </div>
    </main>
  );
}

function InitProblem() {
  const insecure =
    typeof window !== "undefined" && !window.isSecureContext;

  function reload() {
    window.location.reload();
  }

  function resetSignIn() {
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith("privy:")) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Storage is blocked; the reload below is still the best next step.
    }
    window.location.reload();
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6">
      <p className="text-sm text-primary">Pasar Watch</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">
        Sign-in could not start
      </h1>
      <Alert variant="destructive" className="mt-3">
        <AlertTitle>Privy did not finish loading</AlertTitle>
        <AlertDescription>
          {insecure
            ? "This page is not on HTTPS or localhost, so secure sign-in cannot start. Open the deployed HTTPS URL instead."
            : "Allow auth.privy.io and site storage in this browser, then retry."}
        </AlertDescription>
      </Alert>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="button" onClick={reload}>
          Reload
        </Button>
        <Button type="button" variant="outline" onClick={resetSignIn}>
          Reset sign-in
        </Button>
      </div>
    </main>
  );
}
