import { useEffect, useMemo, useState, type FormEvent } from "react";

import { JevPreview } from "@/components/jev-preview";
import { StrategyChart } from "@/components/strategy-chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TokenDisplay } from "@/components/token-display";
import type { SavedJsonStrategy, SaveJsonStrategyInput } from "@/lib/saved-strategies";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChevronDown } from "lucide-react";
import { errorMessage } from "@/lib/errors";
import { runBacktest, type BacktestResult } from "@/lib/backtest";
import { shortAddress } from "@/lib/format";
import {
  FILTER_HINTS,
  FILTER_IDS,
  FILTER_LABELS,
  MAX_STRATEGY_TOKENS,
  PRESETS,
  SIGNAL_HINTS,
  SIGNAL_IDS,
  SIGNAL_LABELS,
  parseStrategyJson,
  type FilterId,
  type SignalId,
  type StrategyConfig,
} from "@/lib/strategy";
import type {
  HistoryPoint,
  JevDecision,
  TokenMeta,
  RuleCondition,
  RuleMetric,
  RuleOperator,
  WatchAddress,
  WatchRule,
} from "@/lib/types";

const METRICS: ReadonlyArray<{ value: RuleMetric; label: string }> = [
  { value: "price", label: "Price (USD)" },
  { value: "change_24h", label: "24h change (%)" },
  { value: "liquidity_usd", label: "Liquidity (USD)" },
  { value: "top10_holder_pct", label: "Top 10 holders (%)" },
];

const OPERATORS: ReadonlyArray<{ value: RuleOperator; label: string }> = [
  { value: "lt", label: "drops below" },
  { value: "lte", label: "is at most" },
  { value: "gt", label: "rises above" },
  { value: "gte", label: "is at least" },
];

const INTERVALS = [
  { value: "60", label: "Every minute" },
  { value: "300", label: "Every 5 minutes" },
  { value: "3600", label: "Every hour" },
];

export interface CreateRuleInput {
  address: string;
  addresses?: string[];
  conditions: RuleCondition;
  intervalSecs: number;
  telegramEnabled: boolean;
}

export function RuleForm({
  addresses,
  rules = [],
  meta = {},
  onCreate,
  onUpdate,
  onDelete,
  onPreview,
  loadHistory,
  loadBacktestHistory,
  savedJsonStrategies = [],
  onSaveJsonStrategy,
  onDeleteJsonStrategy,
  pending,
  initialAddress,
  editingRule,
}: {
  addresses: WatchAddress[];
  rules?: WatchRule[];
  meta?: Record<string, TokenMeta>;
  onCreate: (input: CreateRuleInput) => Promise<void>;
  onUpdate?: (id: string, input: CreateRuleInput) => Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  onPreview?: (input: CreateRuleInput) => Promise<JevDecision>;
  loadHistory?: (address: string) => Promise<HistoryPoint[]>;
  loadBacktestHistory?: (address: string) => Promise<{
    points: HistoryPoint[];
    reserveUsd: number | null;
    poolAgeHours: number | null;
    recentBuyRatio: number | null;
  }>;
  savedJsonStrategies?: SavedJsonStrategy[];
  onSaveJsonStrategy?: (input: SaveJsonStrategyInput) => Promise<void>;
  onDeleteJsonStrategy?: (id: string) => void;
  pending: boolean;
  initialAddress?: string | null;
  editingRule?: WatchRule | null;
}) {
  const [selectedAddresses, setSelectedAddresses] = useState<string[]>(
    initialAddress && addresses.some((item) => item.address === initialAddress)
      ? [initialAddress]
      : addresses[0]
        ? [addresses[0].address]
        : [],
  );
  const address = selectedAddresses[0] ?? "";
  const [metric, setMetric] = useState<RuleMetric>("price");
  const [operator, setOperator] = useState<RuleOperator>("lt");
  const [value, setValue] = useState("");
  const [interval, setInterval] = useState("300");
  const [telegram, setTelegram] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<JevDecision | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [jsonPreset, setJsonPreset] = useState("preset-0");
  const [jsonText, setJsonText] = useState(
    JSON.stringify(PRESETS[0], null, 2),
  );
  const parsedStrategy = useMemo(
    () => parseStrategyJson(jsonText),
    [jsonText],
  );
  const [backtestResults, setBacktestResults] = useState<
    Array<{ address: string; result: BacktestResult }>
  >([]);
  const [backtestPending, setBacktestPending] = useState(false);
  const [backtestError, setBacktestError] = useState<string | null>(null);
  const [savePending, setSavePending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const parsedConfig: StrategyConfig | null = parsedStrategy.config;

  function updateConfig(patch: Partial<StrategyConfig>) {
    if (!parsedConfig) {
      return;
    }
    setJsonText(JSON.stringify({ ...parsedConfig, ...patch }, null, 2));
    setJsonPreset("custom");
  }

  function toggleSignal(id: SignalId) {
    if (!parsedConfig) {
      return;
    }
    updateConfig({
      signals: parsedConfig.signals.includes(id)
        ? parsedConfig.signals.filter((signal) => signal !== id)
        : [...parsedConfig.signals, id],
    });
  }

  function toggleFilter(id: FilterId) {
    if (!parsedConfig) {
      return;
    }
    updateConfig({
      filters: parsedConfig.filters.includes(id)
        ? parsedConfig.filters.filter((filter) => filter !== id)
        : [...parsedConfig.filters, id],
    });
  }

  useEffect(() => {
    setBacktestResults([]);
    setBacktestError(null);
  }, [jsonText, selectedAddresses]);

  async function runStrategyBacktest() {
    const config = parsedStrategy.config;
    if (!config) {
      setBacktestError("Fix the JSON errors before running the backtest.");
      return;
    }
    if (!loadBacktestHistory && !loadHistory) {
      setBacktestError("No history loader available.");
      return;
    }
    if (selectedAddresses.length === 0) {
      setBacktestError("Select at least one token.");
      return;
    }
    setBacktestPending(true);
    setBacktestError(null);
    try {
      const results = await Promise.all(
        selectedAddresses.map(async (address) => {
          const loaded = loadBacktestHistory
            ? await loadBacktestHistory(address)
            : {
                points: (await loadHistory?.(address)) ?? [],
                reserveUsd: null,
                poolAgeHours: null,
                recentBuyRatio: null,
              };
          return {
            address,
            result: runBacktest(address, loaded.points, config, {
              reserveUsd: loaded.reserveUsd,
              poolAgeHours: loaded.poolAgeHours,
              recentBuyRatio: loaded.recentBuyRatio,
            }),
          };
        }),
      );
      setBacktestResults(results);
    } catch (caught) {
      setBacktestError(errorMessage(caught));
    } finally {
      setBacktestPending(false);
    }
  }
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [tab, setTab] = useState("settings");
  const [editingId, setEditingId] = useState<string | null>(null);
  const selectedLabels = addresses
    .filter((item) => selectedAddresses.includes(item.address))
    .map((item) => item.label ?? shortAddress(item.address, 6));
  const tokenSummary =
    selectedLabels.length === 0
      ? "Select tokens"
      : selectedLabels.length === 1
        ? selectedLabels[0]
        : `${selectedLabels.length} tokens selected`;

  useEffect(() => {
    if (editingRule) {
      startEdit(editingRule);
      return;
    }
    setEditingId(null);
    if (
      initialAddress &&
      addresses.some((item) => item.address === initialAddress)
    ) {
      setSelectedAddresses([initialAddress]);
      return;
    }
    setSelectedAddresses((previous) => {
      const valid = previous.filter((candidate) =>
        addresses.some((item) => item.address === candidate),
      );
      return valid.length > 0
        ? valid
        : addresses[0]
          ? [addresses[0].address]
          : [];
    });
  }, [addresses, initialAddress, editingRule]);

  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
  }, [selectedAddresses, metric, operator, value, interval, telegram]);

  useEffect(() => {
    if (!loadHistory || !address) {
      setHistory([]);
      setHistoryLoading(false);
      setHistoryError(null);
      return;
    }
    let active = true;
    setHistoryLoading(true);
    setHistoryError(null);
    void (async () => {
      try {
        const points = await loadHistory(address);
        if (active) {
          setHistory(points);
        }
      } catch (caught) {
        if (active) {
          setHistoryError(errorMessage(caught));
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [address, loadHistory]);

  function buildInput(): CreateRuleInput | null {
    if (selectedAddresses.length === 0) {
      setError("Select at least one token.");
      return null;
    }
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
      setError("Enter a number for the threshold.");
      return null;
    }
    if (
      (metric === "price" || metric === "liquidity_usd") &&
      amount <= 0
    ) {
      setError("Price and liquidity thresholds must be greater than zero.");
      return null;
    }
    if (
      metric === "top10_holder_pct" &&
      (amount < 0.01 || amount > 100)
    ) {
      setError("Top-10 holder threshold must be between 0.01% and 100%.");
      return null;
    }
    return {
      address: selectedAddresses[0],
      addresses: selectedAddresses,
      conditions: { metric, operator, value: amount },
      intervalSecs: Number(interval),
      telegramEnabled: telegram,
    };
  }

  function startEdit(rule: WatchRule) {
    setEditingId(rule.id);
    setSelectedAddresses([rule.address]);
    setMetric(rule.conditions.metric);
    setOperator(rule.conditions.operator);
    setValue(String(rule.conditions.value));
    setInterval(String(rule.intervalSecs));
    setTelegram(rule.telegramEnabled);
    setError(null);
    setPreview(null);
    setTab("settings");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = buildInput();
    if (!input) {
      return;
    }
    setError(null);
    try {
      if (editingId && onUpdate) {
        await onUpdate(editingId, input);
      } else {
        await onCreate(input);
        setValue("");
      }
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function previewDecision() {
    if (!onPreview) {
      return;
    }
    const input = buildInput();
    if (!input) {
      return;
    }
    setError(null);
    setPreviewPending(true);
    setPreviewError(null);
    try {
      setPreview(await onPreview(input));
    } catch (caught) {
      setPreviewError(errorMessage(caught));
    } finally {
      setPreviewPending(false);
    }
  }

    async function saveJsonStrategy() {
    if (!parsedStrategy.config || !onSaveJsonStrategy) return;
    setSavePending(true);
    setSaveError(null);
    try {
      await onSaveJsonStrategy({
      name: parsedStrategy.config.name,
      config: parsedStrategy.config,
      addresses: selectedAddresses,
      intervalSecs: Number(interval),
      telegramEnabled: true,
      results: backtestResults.map(({ address, result }) => ({
        address,
        netReturnPct: result.netReturnPct,
        winRatePct: result.winRatePct,
        totalTrades: result.totalTrades,
        })),
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save strategy.");
    } finally {
      setSavePending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4">
      <Tabs value={tab} onValueChange={setTab} className="gap-3">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="json">JSON</TabsTrigger>
          <TabsTrigger value="saved">Saved</TabsTrigger>
        </TabsList>

        <TabsContent value="settings" className="mt-3 grid gap-3">
          <div className="grid gap-2">
            <Label>Tokens</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-between"
                  disabled={addresses.length === 0 || editingId !== null}
                >
                  {selectedAddresses.length === 1 ? (
                    <TokenDisplay
                      address={selectedAddresses[0]}
                      meta={meta[selectedAddresses[0]]}
                      fallbackLabel={
                        addresses.find(
                          (item) => item.address === selectedAddresses[0],
                        )?.label
                      }
                      showIcon
                    />
                  ) : (
                    <span className="truncate">{tokenSummary}</span>
                  )}
                  <ChevronDown className="size-4 shrink-0 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="max-h-64 w-(--radix-dropdown-menu-trigger-width) overflow-y-auto">
                <DropdownMenuLabel>Watchlist tokens</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {addresses.map((item) => (
                  <DropdownMenuCheckboxItem
                    key={item.id}
                    checked={selectedAddresses.includes(item.address)}
                    onSelect={(event) => event.preventDefault()}
                    disabled={
                      !selectedAddresses.includes(item.address) &&
                      selectedAddresses.length >= MAX_STRATEGY_TOKENS
                    }
                    onCheckedChange={(checked) =>
                      setSelectedAddresses((previous) =>
                        checked
                          ? previous.length >= MAX_STRATEGY_TOKENS
                            ? previous
                            : [...new Set([...previous, item.address])]
                          : previous.filter(
                              (candidate) => candidate !== item.address,
                            ),
                      )
                    }
                  >
                    <TokenDisplay
                      address={item.address}
                      meta={meta[item.address]}
                      fallbackLabel={item.label}
                      showIcon
                    />
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {selectedAddresses.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {selectedAddresses.map((selected) => (
                  <TokenDisplay
                    key={selected}
                    address={selected}
                    meta={meta[selected]}
                    fallbackLabel={
                      addresses.find((item) => item.address === selected)
                        ?.label
                    }
                    showIcon
                    compact
                    className="rounded-md border border-border/60 bg-muted/30 px-2 py-1"
                  />
                ))}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              One strategy applies to the selected tokens (
              {selectedAddresses.length} selected, up to{" "}
              {MAX_STRATEGY_TOKENS}).
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="rule-metric">Watch</Label>
              <Select
                value={metric}
                onValueChange={(value) => setMetric(value as RuleMetric)}
              >
                <SelectTrigger id="rule-metric" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {METRICS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rule-operator">When it</Label>
              <Select
                value={operator}
                onValueChange={(value) => setOperator(value as RuleOperator)}
              >
                <SelectTrigger id="rule-operator" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {OPERATORS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="rule-value">Threshold</Label>
            <Input
              id="rule-value"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              inputMode="decimal"
              placeholder="0.000002"
              className="font-mono text-sm"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="rule-interval">Check</Label>
            <Select value={interval} onValueChange={setInterval}>
              <SelectTrigger id="rule-interval" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {INTERVALS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="rule-telegram"
              checked={telegram}
              onCheckedChange={setTelegram}
            />
            <Label htmlFor="rule-telegram">Send signals to Telegram too</Label>
          </div>
        </TabsContent>

        <TabsContent value="preview" className="mt-3 grid gap-3">
          {loadHistory ? (
            <div className="grid gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-medium">Recent price</p>
                <span className="text-xs text-muted-foreground">
                  24h · watches{" "}
                  {METRICS.find((item) => item.value === metric)?.label ??
                    metric}
                </span>
              </div>
              <StrategyChart
                points={history}
                loading={historyLoading}
                error={historyError}
                threshold={
                  value.trim() === "" || !Number.isFinite(Number(value))
                    ? null
                    : Number(value)
                }
                operator={operator}
                metric={metric}
              />
            </div>
          ) : null}

          {onPreview ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void previewDecision()}
              disabled={pending || previewPending || addresses.length === 0}
            >
              {previewPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Reading JEV…
                </>
              ) : (
                "JEV preview"
              )}
            </Button>
          ) : null}

          {previewError ? (
            <Alert variant="destructive">
              <AlertDescription>{previewError}</AlertDescription>
            </Alert>
          ) : null}
          {preview ? <JevPreview decision={preview} /> : null}
          <p className="text-xs text-muted-foreground">
            JEV is ThePasar&apos;s pre-save review of the token and rule: it
            scores add / wait / skip. The big chart stays focused on watchlist
            performance.
          </p>
        </TabsContent>

        <TabsContent value="json" className="mt-3 grid gap-3">
          <div className="grid gap-2">
            <Label>Modules</Label>
            <div className="flex flex-wrap gap-1.5">
              {SIGNAL_IDS.map((signal) => {
                const active = parsedConfig?.signals.includes(signal) ?? false;
                return (
                  <Button
                    key={signal}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    className="h-7 px-2 text-xs"
                    title={SIGNAL_HINTS[signal]}
                    aria-pressed={active}
                    onClick={() => toggleSignal(signal)}
                    disabled={!parsedConfig}
                  >
                    {SIGNAL_LABELS[signal]}
                  </Button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Combine buys</span>
              <ToggleGroup
                type="single"
                value={parsedConfig?.combineMode ?? "AND"}
                onValueChange={(value) => {
                  if (value === "AND" || value === "OR") {
                    updateConfig({ combineMode: value });
                  }
                }}
                variant="outline"
                size="sm"
                disabled={!parsedConfig}
              >
                <ToggleGroupItem value="AND" className="h-7 px-3 text-xs">
                  AND
                </ToggleGroupItem>
                <ToggleGroupItem value="OR" className="h-7 px-3 text-xs">
                  OR
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILTER_IDS.map((filter) => {
                const active = parsedConfig?.filters.includes(filter) ?? false;
                return (
                  <Button
                    key={filter}
                    type="button"
                    size="sm"
                    variant={active ? "secondary" : "outline"}
                    className="h-7 px-2 text-xs"
                    title={FILTER_HINTS[filter]}
                    aria-pressed={active}
                    onClick={() => toggleFilter(filter)}
                    disabled={!parsedConfig}
                  >
                    {FILTER_LABELS[filter]}
                  </Button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="strategy-preset">Preset</Label>
            <Select
              value={jsonPreset}
              onValueChange={(value) => {
                setJsonPreset(value);
                if (value.startsWith("preset-")) {
                  const preset = PRESETS[Number(value.slice(7))];
                  if (preset) {
                    setJsonText(JSON.stringify(preset, null, 2));
                  }
                }
              }}
            >
              <SelectTrigger id="strategy-preset" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="custom">Custom JSON</SelectItem>
                  {PRESETS.map((preset, index) => (
                    <SelectItem key={preset.name} value={`preset-${index}`}>
                      {preset.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Textarea
              id="strategy-json"
              value={jsonText}
              onChange={(event) => {
                setJsonText(event.target.value);
                setJsonPreset("custom");
              }}
              rows={12}
              spellCheck={false}
              aria-label="Strategy JSON"
              className="font-mono text-xs"
            />
          </div>
          {parsedStrategy.errors.length > 0 ? (
            <Alert variant="destructive">
              <AlertDescription>
                <ul className="list-inside list-disc">
                  {parsedStrategy.errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : parsedStrategy.config ? (
            <div className="flex flex-wrap items-center gap-2">
              {parsedStrategy.config.signals.map((signal) => (
                <Badge key={signal} variant="secondary">
                  {SIGNAL_LABELS[signal]}
                </Badge>
              ))}
              <Badge variant="outline">{parsedStrategy.config.combineMode}</Badge>
              {parsedStrategy.config.filters.map((filter) => (
                <Badge key={filter} variant="outline">
                  {FILTER_LABELS[filter]}
                </Badge>
              ))}
              {parsedStrategy.config.minReserveUsd !== undefined ? (
                <span className="text-xs text-muted-foreground">
                  min liquidity ${parsedStrategy.config.minReserveUsd.toLocaleString()}
                </span>
              ) : null}
            </div>
          ) : null}
          <Button
            type="button"
            onClick={() => void runStrategyBacktest()}
            disabled={
              backtestPending ||
              selectedAddresses.length === 0 ||
              parsedStrategy.errors.length > 0
            }
          >
            {backtestPending ? (
              <>
                <Spinner data-icon="inline-start" />
                Backtesting…
              </>
            ) : (
              "Run backtest"
            )}
          </Button>
          {backtestError ? (
            <Alert variant="destructive">
              <AlertDescription>{backtestError}</AlertDescription>
            </Alert>
          ) : null}
          {backtestResults.length > 0 ? (
            <div className="grid gap-2">
              <p className="text-sm font-medium">
                Backtest · 1h candles · long-only · 0.2% fees
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Token</TableHead>
                    <TableHead>Raw</TableHead>
                    <TableHead>Adj.</TableHead>
                    <TableHead>Win</TableHead>
                    <TableHead>Trades</TableHead>
                    <TableHead>Drawdown</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {backtestResults.map(({ address, result }) => (
                    <TableRow key={address}>
                      <TableCell>
                        <TokenDisplay address={address} meta={meta[address]} />
                      </TableCell>
                      <TableCell
                        className={
                          result.rawReturnPct >= 0
                            ? "text-emerald-500"
                            : "text-destructive"
                        }
                      >
                        {result.rawReturnPct >= 0 ? "+" : ""}
                        {result.rawReturnPct.toFixed(2)}%
                      </TableCell>
                      <TableCell
                        className={
                          result.netReturnPct >= 0
                            ? "text-emerald-500"
                            : "text-destructive"
                        }
                      >
                        {result.netReturnPct >= 0 ? "+" : ""}
                        {result.netReturnPct.toFixed(2)}%
                      </TableCell>
                      <TableCell>{result.winRatePct.toFixed(1)}%</TableCell>
                      <TableCell>{result.totalTrades}</TableCell>
                      <TableCell>
                        {result.maxDrawdownPct.toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {backtestResults.some(({ result }) => result.note) ? (
                <p className="text-xs text-muted-foreground">
                  {backtestResults.find(({ result }) => result.note)?.result.note}
                </p>
              ) : null}
            </div>
          ) : null}
          {saveError ? (
            <Alert variant="destructive">
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => void saveJsonStrategy()}
              disabled={
                savePending ||
                !onSaveJsonStrategy ||
                selectedAddresses.length === 0 ||
                parsedStrategy.errors.length > 0
              }
            >
              {savePending ? "Saving…" : "Save JSON strategy"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Saves the config and backtest results, and applies its band to the
              watch chart.
            </p>
          </div>
          {savedJsonStrategies.length > 0 ? (
            <div className="grid gap-2">
              <p className="text-sm font-medium">Saved JSON strategies</p>
              {savedJsonStrategies.map((saved) => (
                <div
                  key={saved.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{saved.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {saved.addresses.length} token
                      {saved.addresses.length === 1 ? "" : "s"} ·{" "}
                      {new Date(saved.createdAt).toLocaleDateString()}
                      {saved.results.length > 0
                        ? ` · ${saved.results.length} backtested`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeleteJsonStrategy?.(saved.id)}
                  >
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="saved" className="mt-3 grid gap-4">
          {rules.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>No saved strategies</EmptyTitle>
                <EmptyDescription>
                  Strategies you add appear here grouped by token.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            Object.entries(
              rules.reduce<Record<string, WatchRule[]>>((grouped, rule) => {
                grouped[rule.address] = [...(grouped[rule.address] ?? []), rule];
                return grouped;
              }, {}),
            ).map(([tokenAddress, tokenRules]) => {
              return (
                <div key={tokenAddress} className="grid gap-2">
                  <TokenDisplay
                    address={tokenAddress}
                    meta={meta[tokenAddress]}
                    fallbackLabel={
                      addresses.find((item) => item.address === tokenAddress)
                        ?.label
                    }
                    className="text-sm"
                  />
                  <div className="grid gap-2">
                    {tokenRules.map((rule) => {
                      const jev = rule.jev;
                      const choice =
                        jev && jev.answer.type === "choice"
                          ? `${jev.answer.choice} ${Math.round(
                              jev.answer.confidence * 100,
                            )}%`
                          : jev && jev.answer.type === "noul"
                            ? `${Math.round(jev.answer.noul * 100)}% likely`
                            : null;
                      return (
                        <div
                          key={rule.id}
                          className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 p-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm">
                              {
                                METRICS.find(
                                  (item) =>
                                    item.value === rule.conditions.metric,
                                )?.label
                              }{" "}
                              {OPERATORS.find(
                                (item) =>
                                  item.value === rule.conditions.operator,
                              )?.label ?? rule.conditions.operator}{" "}
                              {rule.conditions.value}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {INTERVALS.find(
                                (item) =>
                                  Number(item.value) === rule.intervalSecs,
                              )?.label ?? `Every ${rule.intervalSecs}s`}{" "}
                              · Telegram {rule.telegramEnabled ? "on" : "off"}
                            </p>
                            {choice ? (
                              <Badge
                                variant={
                                  jev?.answer.type === "choice" &&
                                  jev.answer.choice === "skip"
                                    ? "destructive"
                                    : "outline"
                                }
                                className="mt-1"
                              >
                                JEV {choice}
                              </Badge>
                            ) : null}
                          </div>
                          <div className="flex gap-1">
                            {onUpdate ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => startEdit(rule)}
                                disabled={pending}
                              >
                                Edit
                              </Button>
                            ) : null}
                            {onDelete ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void onDelete(rule.id)}
                                disabled={pending}
                              >
                                Stop
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </TabsContent>
      </Tabs>

      {error ? (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="mt-3 flex gap-2">
        {editingId ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEditingId(null);
              setValue("");
            }}
            disabled={pending}
          >
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          className="flex-1"
          disabled={pending || addresses.length === 0}
        >
          {pending ? (
            <>
              <Spinner data-icon="inline-start" />
              Saving…
            </>
          ) : editingId ? (
            "Update strategy"
          ) : (
            "Save strategy"
          )}
        </Button>
      </div>
    </form>
  );
}
