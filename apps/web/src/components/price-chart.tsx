import { memo, useEffect, useMemo, useRef, useState } from "react";

import {
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Label,
  Line,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { TokenDisplay } from "@/components/token-display";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildChartData,
  chartExtent,
  chartWindow,
  prepareSeries,
  type PreparedSeries,
} from "@/lib/chart";
import { formatUsd } from "@/lib/format";
import {
  FORECAST_HORIZONS,
  FORECAST_MODEL_HINTS,
  FORECAST_MODEL_IDS,
  FORECAST_MODEL_LABELS,
  runForecast,
  type ForecastModelId,
} from "@/lib/prediction";
import { TIMEFRAMES, TIMEFRAME_CONFIG, type Timeframe } from "@/lib/timeframes";
import type { LivePrice } from "@/lib/use-live-prices";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type {
  HistorySeries,
  Prediction,
  RuleOperator,
  WatchRule,
} from "@/lib/types";

const OPERATOR_LABELS: Record<RuleOperator, string> = {
  lt: "drops below",
  lte: "is at most",
  gt: "rises above",
  gte: "is at least",
};

const METRIC_LABELS: Record<WatchRule["conditions"]["metric"], string> = {
  price: "price",
  change_24h: "24h change",
  liquidity_usd: "liquidity",
  top10_holder_pct: "top-10 holders",
};

interface StrategyBand {
  rule: WatchRule;
  series: PreparedSeries;
  color: string;
  thresholdPct: number | null;
  inRange: boolean;
  below: boolean;
}

function PriceTag({
  x,
  y,
  value,
  color,
}: {
  x: number;
  y: number;
  value: string;
  color: string;
}) {
  const width = Math.max(42, value.length * 5.8 + 14);
  return (
    <g>
      <rect
        x={x + 8}
        y={y - 9}
        width={width}
        height={18}
        rx={9}
        fill={color}
      />
      <text
        x={x + 14}
        y={y + 3.5}
        fill="var(--background)"
        fontSize={10}
        fontWeight={600}
      >
        {value}
      </text>
    </g>
  );
}

function PriceChartComponent({
  series,
  labels,
  timeframe,
  onTimeframeChange,
  loading = false,
  refreshing = false,
  error = null,
  note = null,
  strategies = [],
  jsonStrategies = [],
  predictions = [],
  livePrices = {},
  liveConnected = false,
  infoOpen = false,
  onInfoOpenChange,
  onSelectToken,
}: {
  series: HistorySeries[];
  labels: Record<string, string>;
  timeframe: Timeframe;
  onTimeframeChange: (timeframe: Timeframe) => void;
  loading?: boolean;
  refreshing?: boolean;
  error?: string | null;
  note?: string | null;
  strategies?: WatchRule[];
  jsonStrategies?: SavedJsonStrategy[];
  predictions?: Prediction[];
  livePrices?: Record<string, LivePrice>;
  liveConnected?: boolean;
  infoOpen?: boolean;
  onInfoOpenChange?: (open: boolean) => void;
  onSelectToken?: (address: string) => void;
}) {
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [viewDomain, setViewDomain] = useState<[number, number] | null>(null);
  const [panning, setPanning] = useState(false);
  const [forecastOn, setForecastOn] = useState(true);
  const [forecastModel, setForecastModel] =
    useState<ForecastModelId>("monte_carlo_gbm");
  const [forecastHorizon, setForecastHorizon] = useState(12);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const panRef = useRef<{ x: number; domain: [number, number] } | null>(null);
  const panFrame = useRef<number | null>(null);
  const panLatestX = useRef<number | null>(null);
  const zoomFrame = useRef<number | null>(null);
  const pendingZoom = useRef<{ anchor: number; factor: number } | null>(null);

  const timeframeConfig = TIMEFRAME_CONFIG[timeframe];
  const rangeHours = timeframeConfig.windowHours;
  const preparedAll = useMemo(
    () => prepareSeries(series, labels, rangeHours),
    [series, labels, rangeHours],
  );
  const prepared = useMemo(
    () => preparedAll.filter((item) => !hidden[item.address]),
    [preparedAll, hidden],
  );
  const window = useMemo(
    () => chartWindow(series, rangeHours),
    [series, rangeHours],
  );
  const liveTime = Math.floor(Date.now() / 1000);
  const { liveRow, liveValues } = useMemo(() => {
    const row: Record<string, number | null> = { time: liveTime };
    const values: number[] = [];
    for (const item of prepared) {
      const live = livePrices[item.address];
      if (!live || !Number.isFinite(live.price) || item.points.length === 0) {
        continue;
      }
      const base = item.lastPrice / (1 + item.lastPct / 100);
      if (!Number.isFinite(base) || base <= 0) {
        continue;
      }
      const pct = (live.price / base - 1) * 100;
      row[item.key] = pct;
      values.push(pct);
    }
    return { liveRow: row, liveValues: values };
  }, [prepared, livePrices, liveTime]);
  const colorFor = (item: PreparedSeries) => {
    const index = preparedAll.findIndex(
      (candidate) => candidate.address === item.address,
    );
    return `var(--chart-${(index % 6) + 1})`;
  };
  const forecasts = useMemo(() => {
    if (!forecastOn) {
      return [];
    }
    return prepared.flatMap((item) => {
      const raw = series.find((candidate) => candidate.address === item.address);
      if (!raw) {
        return [];
      }
      const result = runForecast({
        address: item.address,
        points: raw.points,
        model: forecastModel,
        horizon: forecastHorizon,
        intervalSecs: timeframeConfig.seconds,
      });
      return result.cone.length > 0
        ? [
            {
              key: `forecast-${item.address}`,
              item,
              result,
              color: colorFor(item),
            },
          ]
        : [];
    });
  }, [
    forecastOn,
    prepared,
    series,
    forecastModel,
    forecastHorizon,
    timeframeConfig.seconds,
    preparedAll,
  ]);
  const forecastSpan =
    forecasts.length > 0 ? forecastHorizon * timeframeConfig.seconds : 0;
  const forecastStart =
    forecasts.length > 0
      ? Math.max(
          ...forecasts.map(
            (forecast) => forecast.item.points.at(-1)?.time ?? 0,
          ),
        )
      : null;
  const extent = useMemo(() => {
    const computed = chartExtent(prepared);
    if (!computed) {
      return null;
    }
    const liveMin = liveValues.length > 0 ? Math.min(...liveValues) : null;
    const liveMax = liveValues.length > 0 ? Math.max(...liveValues) : null;
    const forecastValues = forecasts.flatMap(({ item, result }) =>
      result.cone.flatMap((point) => [
        (point.p10 / item.basePrice - 1) * 100,
        (point.p90 / item.basePrice - 1) * 100,
      ]),
    );
    const forecastMin =
      forecastValues.length > 0 ? Math.min(...forecastValues) : null;
    const forecastMax =
      forecastValues.length > 0 ? Math.max(...forecastValues) : null;
    return {
      ...computed,
      min: Math.min(
        computed.min,
        liveMin ?? computed.min,
        forecastMin ?? computed.min,
      ),
      max: Math.max(
        computed.max,
        liveMax ?? computed.max,
        forecastMax ?? computed.max,
      ),
    };
  }, [prepared, liveValues, forecasts]);
  const strategyBandWidth = useMemo(
    () =>
      extent
        ? Math.max(0.05, Math.min(2, (extent.max - extent.min) * 0.06))
        : 0.15,
    [extent],
  );
  const manualTargets = useMemo(
    () =>
      predictions.flatMap((prediction) => {
        const item = prepared.find(
          (candidate) => candidate.address === prediction.address,
        );
        if (!item || !extent) {
          return [];
        }
        const expires =
          Date.parse(prediction.createdAt) / 1000 +
          prediction.horizonHours * 3_600;
        if (!Number.isFinite(expires) || expires < liveTime) {
          return [];
        }
        const pct = (prediction.targetPrice / item.basePrice - 1) * 100;
        return [
          {
            id: prediction.id,
            label: item.label,
            target: prediction.targetPrice,
            pct,
            inRange: pct >= extent.min && pct <= extent.max,
            color: colorFor(item),
          },
        ];
      }),
    [predictions, prepared, extent, liveTime, preparedAll],
  );

  const latestPerToken = useMemo(() => {
    const latest = new Map<string, WatchRule>();
    for (const rule of strategies) {
      if (!latest.has(rule.address)) {
        latest.set(rule.address, rule);
      }
    }
    return latest;
  }, [strategies]);

  const strategyBands = useMemo(() => {
    const bands: StrategyBand[] = [];
    for (const rule of latestPerToken.values()) {
      const strategySeries = preparedAll.find(
        (item) => item.address === rule.address,
      );
      if (!strategySeries) {
        continue;
      }
      const rawSeries = series.find((item) => item.address === rule.address);
      const baseClose = rawSeries?.points[0]?.close;
      const thresholdPrice =
        rule.conditions.metric === "price" ? rule.conditions.value : null;
      const thresholdPct =
        thresholdPrice !== null &&
        baseClose !== undefined &&
        baseClose > 0 &&
        Number.isFinite(thresholdPrice)
          ? (thresholdPrice / baseClose - 1) * 100
          : null;
      bands.push({
        rule,
        series: strategySeries,
        color: colorFor(strategySeries),
        thresholdPct,
        inRange:
          thresholdPct !== null &&
          extent !== null &&
          thresholdPct >= extent.min &&
          thresholdPct <= extent.max,
        below:
          rule.conditions.operator === "lt" ||
          rule.conditions.operator === "lte",
      });
    }
    return bands;
  }, [latestPerToken, preparedAll, series, extent]);

  const jsonBands = useMemo(() => {
    const latest = new Map<string, SavedJsonStrategy>();
    for (const saved of jsonStrategies) {
      for (const address of saved.addresses) {
        if (!latest.has(address)) latest.set(address, saved);
      }
    }
    return [...latest.entries()].flatMap(([address, saved]) => {
      const item = preparedAll.find((candidate) => candidate.address === address);
      if (!item) return [];
      return [
        {
          key: `${saved.id}:${address}`,
          name: saved.name,
          address,
          series: item,
          color: colorFor(item),
        },
      ];
    });
  }, [jsonStrategies, preparedAll]);

  const config: ChartConfig = useMemo(
    () =>
      Object.fromEntries(
        prepared.map((item) => [
          item.key,
          {
            label: (
              <TokenDisplay
                address={item.address}
                meta={{
                  symbol: item.symbol,
                  name: item.name,
                  image: item.image,
                }}
                fallbackLabel={item.label}
                showIcon
              />
            ),
            color: colorFor(item),
          },
        ]),
      ),
    [prepared],
  );

  const { data, chartData } = useMemo(() => {
    const baseData = buildChartData(prepared);
    const nextData =
      liveValues.length > 0
        ? [...baseData, liveRow as (typeof baseData)[number]]
        : baseData;
    const rows = new Map<number, Record<string, number | null>>();
    for (const row of nextData) {
      rows.set(row.time, { ...row });
    }
    for (const [index, forecast] of forecasts.entries()) {
      const last = forecast.item.points.at(-1);
      if (!last) {
        continue;
      }
      const anchor = rows.get(last.time) ?? { time: last.time };
      anchor[`forecast${index}Lower`] = last.pct;
      anchor[`forecast${index}Band`] = 0;
      anchor[`forecast${index}P10`] = last.pct;
      anchor[`forecast${index}P50`] = last.pct;
      anchor[`forecast${index}P90`] = last.pct;
      rows.set(last.time, anchor);
      for (const point of forecast.result.cone) {
        const p10 = (point.p10 / forecast.item.basePrice - 1) * 100;
        const p50 = (point.p50 / forecast.item.basePrice - 1) * 100;
        const p90 = (point.p90 / forecast.item.basePrice - 1) * 100;
        const row = rows.get(point.time) ?? { time: point.time };
        row[`forecast${index}Lower`] = p10;
        row[`forecast${index}Band`] = p90 - p10;
        row[`forecast${index}P10`] = p10;
        row[`forecast${index}P50`] = p50;
        row[`forecast${index}P90`] = p90;
        rows.set(point.time, row);
      }
    }
    const nextChartData = [...rows.values()]
      .sort((left, right) => (left.time ?? 0) - (right.time ?? 0))
      .map((row) => {
        const next: Record<string, number | null> = { ...row };
        for (const [index, band] of strategyBands.entries()) {
          if (hidden[band.series.address]) {
            continue;
          }
          const lineValue = row[band.series.key];
          if (typeof lineValue !== "number") {
            continue;
          }
          next[`strategy${index}Lower`] = lineValue - strategyBandWidth;
          next[`strategy${index}Band`] = strategyBandWidth * 2;
          next[`strategy${index}Upper`] = lineValue + strategyBandWidth;
        }

        for (const [index, band] of jsonBands.entries()) {
          if (hidden[band.address]) {
            continue;
          }
          const lineValue = row[band.series.key];
          if (typeof lineValue !== "number") {
            continue;
          }
          next[`json${index}Lower`] = lineValue - strategyBandWidth;
          next[`json${index}Band`] = strategyBandWidth * 2;
          next[`json${index}Upper`] = lineValue + strategyBandWidth;
        }
        return next;
      });
    return { data: nextData, chartData: nextChartData };
  }, [
    prepared,
    liveRow,
    liveValues,
    strategyBands,
    jsonBands,
    hidden,
    strategyBandWidth,
    forecasts,
  ]);

  const lastPoints = useMemo(
    () =>
      prepared
        .flatMap((item) => {
          let lastRow: (typeof data)[number] | undefined;
          for (let index = data.length - 1; index >= 0; index -= 1) {
            if (typeof data[index][item.key] === "number") {
              lastRow = data[index];
              break;
            }
          }
          if (!lastRow) return [];
          const livePrice = livePrices[item.address]?.price;
          return [
            {
              key: item.address,
              x: lastRow.time,
              y: lastRow[item.key] as number,
              color: colorFor(item),
              price:
                typeof livePrice === "number" && livePrice > 0
                  ? livePrice
                  : item.lastPrice,
            },
          ];
        })
        .sort((a, b) => a.y - b.y),
    [prepared, data, livePrices],
  );

  const missingTokens = useMemo(
    () =>
      [...latestPerToken.keys()].filter(
        (address) => !preparedAll.some((item) => item.address === address),
      ),
    [latestPerToken, preparedAll],
  );
  const missingJsonTokens = useMemo(() => {
    const missing = new Set<string>();
    for (const saved of jsonStrategies) {
      for (const address of saved.addresses) {
        if (!preparedAll.some((item) => item.address === address)) {
          missing.add(address);
        }
      }
    }
    return [...missing];
  }, [jsonStrategies, preparedAll]);
  const outsideRange = useMemo(
    () =>
      strategyBands.filter(
        (band) => band.thresholdPct !== null && !band.inRange,
      ),
    [strategyBands],
  );

  const formatTime = (time: number) => {
    const date = new Date(time * 1000);
    const clock = date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    if (timeframeConfig.tick === "date") {
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }
    if (timeframeConfig.tick === "datetime") {
      return `${date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
      })} ${clock}`;
    }
    return clock;
  };
  const latestPointTime = series.reduce(
    (max, item) => Math.max(max, item.points.at(-1)?.time ?? 0),
    0,
  );

  const seriesKey = series.map((item) => item.address).join(",");
  const defaultDomain: [number, number] | null = window
    ? [
        Math.max(window.end, liveTime) - rangeHours * 3_600,
        Math.max(window.end, liveTime) +
          Math.max(rangeHours * 3_600 * 0.04, forecastSpan),
      ]
    : extent
      ? [extent.start, extent.end + forecastSpan]
      : null;
  const minSpan = timeframeConfig.seconds * 5;
  const dataStart = extent?.start ?? null;
  const dataEnd = extent
    ? Math.max(extent.end, liveTime) + forecastSpan
    : null;
  const clampView = (start: number, end: number): [number, number] => {
    const lower = dataStart ?? start;
    const upper = dataEnd ?? end;
    const span = Math.min(
      Math.max(end - start, minSpan),
      Math.max(upper - lower, minSpan),
    );
    const nextStart = Math.min(
      Math.max(start, lower),
      Math.max(lower, upper - span),
    );
    return [nextStart, nextStart + span];
  };
  const zoomAt = (anchor: number, factor: number) => {
    const base = viewDomain ?? defaultDomain;
    if (!base) return;
    const span = base[1] - base[0];
    const nextSpan = Math.min(
      Math.max(span * factor, minSpan),
      Math.max((dataEnd ?? base[1]) - (dataStart ?? base[0]), minSpan),
    );
    const ratio = (anchor - base[0]) / span;
    const start = anchor - ratio * nextSpan;
    setViewDomain(clampView(start, start + nextSpan));
  };
  const zoomRef = useRef({ view: defaultDomain, zoomAt });
  zoomRef.current = { view: viewDomain ?? defaultDomain, zoomAt };
  useEffect(() => {
    setViewDomain(null);
  }, [timeframe, seriesKey, forecastSpan]);
  useEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const base = zoomRef.current.view;
      if (!base) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(
        Math.max((event.clientX - rect.left) / rect.width, 0),
        1,
      );
      const anchor = base[0] + ratio * (base[1] - base[0]);
      const factor = Math.exp(event.deltaY * 0.0015);
      const pending = pendingZoom.current;
      pendingZoom.current = {
        anchor,
        factor: (pending?.factor ?? 1) * factor,
      };
      if (zoomFrame.current === null) {
        zoomFrame.current = requestAnimationFrame(() => {
          zoomFrame.current = null;
          const next = pendingZoom.current;
          pendingZoom.current = null;
          if (next) {
            zoomRef.current.zoomAt(next.anchor, next.factor);
          }
        });
      }
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", onWheel);
      if (zoomFrame.current !== null) {
        cancelAnimationFrame(zoomFrame.current);
        zoomFrame.current = null;
      }
    };
  }, [series]);
  const zoomFromCenter = (factor: number) => {
    setViewDomain((previous) => {
      const base = previous ?? defaultDomain;
      if (!base) return previous;
      const span = base[1] - base[0];
      const nextSpan = Math.min(
        Math.max(span * factor, minSpan),
        Math.max((dataEnd ?? base[1]) - (dataStart ?? base[0]), minSpan),
      );
      const start = (base[0] + base[1]) / 2 - nextSpan / 2;
      return clampView(start, start + nextSpan);
    });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const domain = viewDomain ?? defaultDomain;
    if (!domain) return;
    panRef.current = { x: event.clientX, domain };
    setPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!panRef.current) return;
    panLatestX.current = event.clientX;
    if (panFrame.current !== null) return;
    panFrame.current = requestAnimationFrame(() => {
      panFrame.current = null;
      const pan = panRef.current;
      const rect = chartRef.current?.getBoundingClientRect();
      const x = panLatestX.current;
      if (!pan || !rect || rect.width <= 0 || x === null) return;
      const span = pan.domain[1] - pan.domain[0];
      const delta = ((x - pan.x) / rect.width) * span;
      const start = pan.domain[0] - delta;
      setViewDomain(clampView(start, start + span));
    });
  };
  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!panRef.current) return;
    panRef.current = null;
    panLatestX.current = null;
    if (panFrame.current !== null) {
      cancelAnimationFrame(panFrame.current);
      panFrame.current = null;
    }
    setPanning(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // already released
    }
  };

  return (
    <div className="relative h-full min-h-0 overflow-hidden">
      <Sheet open={infoOpen} onOpenChange={onInfoOpenChange} modal={false}>
        <SheetContent
          side="right"
          overlay={false}
          className="w-full sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>Chart details</SheetTitle>
            <SheetDescription>
              {preparedAll.length} token
              {preparedAll.length === 1 ? "" : "s"} · % change · {timeframe}{" "}
              candles
              {preparedAll.length > prepared.length
                ? ` · ${preparedAll.length - prepared.length} hidden`
                : ""}
              {strategyBands.length > 0
                ? ` · strategy bands on ${strategyBands.length} token${
                    strategyBands.length === 1 ? "" : "s"
                  }`
                : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="grid gap-3 overflow-y-auto px-4 pb-6 text-sm">
            {strategyBands.length > 0 ? (
              <div className="grid gap-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Strategy bands
                </p>
                {strategyBands.map((band) => (
                  <div
                    key={band.rule.id}
                    className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 px-2 py-1.5"
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{
                        backgroundColor: band.color,
                        opacity: 0.6,
                      }}
                    />
                    <TokenDisplay
                      address={band.series.address}
                      meta={{
                        symbol: band.series.symbol,
                        name: band.series.name,
                        image: band.series.image,
                      }}
                      fallbackLabel={band.series.label}
                    />
                    <span className="text-xs text-muted-foreground">
                      ·{" "}
                      {band.rule.conditions.metric === "price"
                        ? ""
                        : `${METRIC_LABELS[band.rule.conditions.metric]} `}
                      {OPERATOR_LABELS[band.rule.conditions.operator]}{" "}
                      {band.rule.conditions.value}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
  
          {jsonBands.length > 0 ? (
            <div className="grid gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Saved JSON strategies
              </p>
              {jsonBands.map((band) => (
                <div key={band.key} className="flex items-center gap-2">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: band.color, opacity: 0.6 }}
                  />
                  <TokenDisplay
                    address={band.address}
                    meta={{
                      symbol: band.series.symbol,
                      name: band.series.name,
                      image: band.series.image,
                    }}
                    fallbackLabel={band.series.label}
                  />
                  <span className="text-xs text-muted-foreground">
                    · {band.name}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
            <div className="grid gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Forecasts
              </p>
              {!forecastOn ? (
                <p className="text-xs text-muted-foreground">
                  Forecast overlay is off.
                </p>
              ) : forecasts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No token has enough closed candles for a forecast yet.
                </p>
              ) : (
                forecasts.map(({ key, item, result, color }) => (
                  <div
                    key={key}
                    className="grid gap-1 rounded-md border border-border/60 px-2 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: color, opacity: 0.6 }}
                      />
                      <TokenDisplay
                        address={item.address}
                        meta={{
                          symbol: item.symbol,
                          name: item.name,
                          image: item.image,
                        }}
                        fallbackLabel={item.label}
                      />
                    </div>
                    <span className="text-muted-foreground">
                      {FORECAST_MODEL_LABELS[forecastModel]} · {forecastHorizon}{" "}
                      candles · expected{" "}
                      <span
                        className={
                          result.expectedMovePct >= 0
                            ? "text-emerald-500"
                            : "text-destructive"
                        }
                      >
                        {result.expectedMovePct >= 0 ? "+" : ""}
                        {result.expectedMovePct.toFixed(2)}%
                      </span>{" "}
                      · {result.regime.replace("_", " ").toLowerCase()}
                    </span>
                    <span className="text-muted-foreground">
                      Next candle: up {result.nextCandleProb.upPct}% · flat{" "}
                      {result.nextCandleProb.flatPct}% · down{" "}
                      {result.nextCandleProb.downPct}%
                    </span>
                    {result.note ? (
                      <span className="text-muted-foreground">{result.note}</span>
                    ) : null}
                  </div>
                ))
              )}
            </div>
            {manualTargets.length > 0 ? (
              <div className="grid gap-2">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Manual prediction targets
                </p>
                {manualTargets.map((target) => (
                  <p
                    key={target.id}
                    className="text-xs text-muted-foreground"
                  >
                    {target.label} · {formatUsd(target.target)} ·{" "}
                    {target.inRange
                      ? `${target.pct >= 0 ? "+" : ""}${target.pct.toFixed(1)}% from the chart start`
                      : "outside the visible chart range"}
                  </p>
                ))}
              </div>
            ) : null}
            <div className="grid gap-1">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                How forecasts work
              </p>
              <ul className="grid list-inside list-disc gap-1 text-xs text-muted-foreground">
                {FORECAST_MODEL_IDS.map((model) => (
                  <li key={model}>
                    <span className="text-foreground">
                      {FORECAST_MODEL_LABELS[model]}
                    </span>{" "}
                    — {FORECAST_MODEL_HINTS[model]}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Next-candle odds always come from the three-state Markov matrix.
                Every cone is computed locally from the same closed CoinGecko
                candles, with a deterministic seed per token, candle, and model.
                Forecasts are ranges, never verdicts.
              </p>
              <p className="text-xs text-muted-foreground">
                Data by Coingecko API. Forecast math is ThePasar's, not
                Coingecko's.
              </p>
            </div>
            {missingTokens.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Saved strategy on {missingTokens.length} token
                {missingTokens.length === 1 ? "" : "s"} not in the watchlist;
                add the token to draw its band.
              </p>
            ) : null}
            {missingJsonTokens.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Saved JSON strategy on {missingJsonTokens.length} token
                {missingJsonTokens.length === 1 ? "" : "s"} not in the chart data;
                add the token to draw its band.
              </p>
            ) : null}
            {outsideRange.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                {outsideRange.length} trigger
                {outsideRange.length === 1 ? "" : "s"} outside the visible
                chart range - edit the threshold to see the line.
              </p>
            ) : null}
            {strategyBands.length === 0 &&
            missingTokens.length === 0 &&
            missingJsonTokens.length === 0 &&
            outsideRange.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No strategy overlays on this chart yet.
              </p>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 pl-16">
        <div className="pointer-events-auto flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-background/80 px-2 py-1.5 backdrop-blur">
          <h2
            id="chart-title"
            className="text-sm font-semibold tracking-tight"
          >
            Watchlist chart
          </h2>
          <Select
            value={timeframe}
            onValueChange={(value) => {
              if (TIMEFRAMES.includes(value as Timeframe)) {
                onTimeframeChange(value as Timeframe);
              }
            }}
          >
            <SelectTrigger
              aria-label="Timeframe"
              style={{ height: 22 }}
              className="w-14 rounded-full px-2 py-0 text-[11px] font-medium [&_svg]:size-3"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {TIMEFRAMES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                aria-label="Forecast settings"
                style={{ height: 22 }}
                className="rounded-full px-2 py-0 text-[11px] font-medium [&_svg]:size-3"
              >
                <Sparkles className="size-3" />
                {forecastOn ? "Forecast" : "Forecast off"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuCheckboxItem
                checked={forecastOn}
                onCheckedChange={(value) => setForecastOn(value === true)}
              >
                Show forecasts
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Model</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={forecastModel}
                onValueChange={(value) => {
                  if (FORECAST_MODEL_IDS.includes(value as ForecastModelId)) {
                    setForecastModel(value as ForecastModelId);
                  }
                }}
              >
                {FORECAST_MODEL_IDS.map((model) => (
                  <DropdownMenuRadioItem
                    key={model}
                    value={model}
                    title={FORECAST_MODEL_HINTS[model]}
                  >
                    {FORECAST_MODEL_LABELS[model]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Horizon (candles)</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={String(forecastHorizon)}
                onValueChange={(value) => setForecastHorizon(Number(value))}
              >
                {FORECAST_HORIZONS.map((horizon) => (
                  <DropdownMenuRadioItem
                    key={horizon}
                    value={String(horizon)}
                  >
                    {horizon}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-500">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
            {liveConnected
              ? "Live · stream"
              : refreshing
                ? "Live · updating…"
                : "Live · connecting…"}
            {latestPointTime > 0 ? (
              <span className="text-muted-foreground">
                · last {formatTime(latestPointTime)}
              </span>
            ) : null}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={infoOpen ? "Close chart details" : "Open chart details"}
          className="pointer-events-auto bg-background/90 backdrop-blur"
          onClick={() => onInfoOpenChange?.(!infoOpen)}
        >
          {infoOpen ? (
            <PanelRightClose className="size-4" />
          ) : (
            <PanelRightOpen className="size-4" />
          )}
        </Button>
      </div>

      {error ? (
        <Alert
          variant="destructive"
          className="absolute top-16 right-12 left-16 z-20"
        >
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {note ? (
        <Alert className="absolute top-16 right-12 left-16 z-20">
          <AlertDescription>{note}</AlertDescription>
        </Alert>
      ) : null}

      {(loading || refreshing) && !extent ? (
        <div
          aria-live="polite"
          className="absolute inset-0 flex items-center justify-center rounded-lg border border-dashed border-border"
        >
          <Skeleton className="absolute inset-0 h-full w-full rounded-lg" />
          <div className="relative z-10 flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <Spinner className="size-5" />
            <span>Loading chart…</span>
          </div>
        </div>
      ) : !extent ? (
        <Empty className="absolute inset-0 border">
          <EmptyHeader>
            <EmptyTitle>No chart data</EmptyTitle>
            <EmptyDescription>
              Select a token below or add one to see its path.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          ref={chartRef}
          className={`absolute inset-0 ${panning ? "cursor-grabbing" : "cursor-grab"}`}
          style={{ touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
            <ChartContainer
              config={config}
              className="aspect-auto h-full w-full"
              role="img"
              aria-label={`Token performance · ${timeframe} candles`}
            >
              <ComposedChart
                accessibilityLayer
                data={chartData}
                margin={{ top: 64, right: 96, bottom: 124, left: 0 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="time"
                  type="number"
                  allowDataOverflow
                  domain={viewDomain ?? defaultDomain ?? undefined}
                  tickFormatter={formatTime}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={40}
                  tickMargin={8}
                />
                <YAxis
                  domain={[extent.min, extent.max]}
                  tickFormatter={(value) => `${Number(value).toFixed(1)}%`}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={4}
                  tickCount={5}
                  width={52}
                />
                {lastPoints.map((point) => (
                  <ReferenceDot
                    key={`last-${point.key}`}
                    x={point.x}
                    y={point.y}
                    r={4}
                    fill={point.color}
                    stroke="var(--background)"
                    strokeWidth={2}
                    label={
                      <Label
                        content={(props) => {
                          const viewBox = (
                            props as {
                              viewBox?: { x?: number; y?: number };
                            }
                          ).viewBox;
                          if (
                            viewBox?.x === undefined ||
                            viewBox?.y === undefined
                          ) {
                            return null;
                          }
                          return (
                            <PriceTag
                              x={viewBox.x}
                              y={viewBox.y}
                              value={formatUsd(point.price)}
                              color={point.color}
                            />
                          );
                        }}
                      />
                    }
                  />
                ))}
                <ChartTooltip
                  cursor={{ stroke: "var(--border)", strokeDasharray: "4 4" }}
                  filterNull={false}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(_, payload) => {
                        const time = payload?.[0]?.payload?.time;
                        return typeof time === "number" ? formatTime(time) : "";
                      }}
                    />
                  }
                />
                {strategyBands.flatMap((band, index) =>
                  hidden[band.series.address]
                    ? []
                    : [
                        <Area
                          key={`${band.rule.id}-lower`}
                          dataKey={`strategy${index}Lower`}
                          stackId={`band-${index}`}
                          stroke="none"
                          fill="transparent"
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        <Area
                          key={`${band.rule.id}-band`}
                          dataKey={`strategy${index}Band`}
                          stackId={`band-${index}`}
                          stroke="none"
                          fill={band.color}
                          fillOpacity={0.08}
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        <Line
                          key={`${band.rule.id}-upper`}
                          dataKey={`strategy${index}Upper`}
                          stroke={band.color}
                          strokeOpacity={0.25}
                          strokeDasharray="3 3"
                          strokeWidth={1}
                          dot={false}
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        <Line
                          key={`${band.rule.id}-lower-line`}
                          dataKey={`strategy${index}Lower`}
                          stroke={band.color}
                          strokeOpacity={0.25}
                          strokeDasharray="3 3"
                          strokeWidth={1}
                          dot={false}
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        ...(band.thresholdPct !== null && band.inRange
                          ? [
                              <ReferenceArea
                                key={`${band.rule.id}-zone`}
                                y1={
                                  band.below
                                    ? extent.min
                                    : band.thresholdPct
                                }
                                y2={
                                  band.below
                                    ? band.thresholdPct
                                    : extent.max
                                }
                                fill={band.color}
                                fillOpacity={0.03}
                              />,
                              <ReferenceLine
                                key={`${band.rule.id}-trigger`}
                                y={band.thresholdPct}
                                stroke={band.color}
                                strokeOpacity={0.4}
                                strokeDasharray="4 4"
                              />,
                            ]
                          : []),
                      ],
                )}
                {forecastStart !== null ? (
                  <ReferenceLine
                    className="forecast-start"
                    x={forecastStart}
                    stroke="var(--border)"
                    strokeDasharray="2 4"
                    label={{
                      value: "forecast →",
                      position: "insideTopLeft",
                      fill: "var(--muted-foreground)",
                      fontSize: 9,
                    }}
                  />
                ) : null}
                {manualTargets
                  .filter((target) => target.inRange)
                  .map((target) => (
                    <ReferenceLine
                      key={`manual-${target.id}`}
                      className="manual-target"
                      y={target.pct}
                      stroke={target.color}
                      strokeOpacity={0.55}
                      strokeDasharray="4 4"
                      label={{
                        value: `TGT ${formatUsd(target.target)}`,
                        position: "insideTopRight",
                        fill: target.color,
                        fontSize: 9,
                      }}
                    />
                  ))}
                {forecasts.flatMap(({ item, color }, index) => [
                  <Area
                    key={`forecast-${item.address}-lower`}
                    dataKey={`forecast${index}Lower`}
                    stackId={`forecast-${index}`}
                    stroke="none"
                    fill="transparent"
                    isAnimationActive={false}
                    tooltipType="none"
                  />,
                  <Area
                    key={`forecast-${item.address}-band`}
                    dataKey={`forecast${index}Band`}
                    stackId={`forecast-${index}`}
                    stroke="none"
                    fill={color}
                    fillOpacity={0.06}
                    isAnimationActive={false}
                    tooltipType="none"
                  />,
                  <Line
                    key={`forecast-${item.address}-p90`}
                    dataKey={`forecast${index}P90`}
                    stroke={color}
                    strokeOpacity={0.45}
                    strokeDasharray="3 5"
                    strokeWidth={1}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                    tooltipType="none"
                  />,
                  <Line
                    key={`forecast-${item.address}-p10`}
                    dataKey={`forecast${index}P10`}
                    stroke={color}
                    strokeOpacity={0.45}
                    strokeDasharray="3 5"
                    strokeWidth={1}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                    tooltipType="none"
                  />,
                  <Line
                    key={`forecast-${item.address}-p50`}
                    className="forecast-median"
                    dataKey={`forecast${index}P50`}
                    stroke={color}
                    strokeDasharray="5 4"
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                    tooltipType="none"
                  />,
                ])}
                {prepared.map((item) => (
                  <Line
                    key={item.key}
                    type="step"
                    dataKey={item.key}
                    stroke={`var(--color-${item.key})`}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                ))}
  
                {jsonBands.flatMap((band, index) =>
                  hidden[band.address]
                    ? []
                    : [
                        <Area
                          key={`${band.key}-lower`}
                          dataKey={`json${index}Lower`}
                          stackId={`json-band-${index}`}
                          stroke="none"
                          fill="transparent"
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        <Area
                          key={`${band.key}-band`}
                          dataKey={`json${index}Band`}
                          stackId={`json-band-${index}`}
                          stroke="none"
                          fill={band.color}
                          fillOpacity={0.08}
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        <Line
                          key={`${band.key}-upper`}
                          dataKey={`json${index}Upper`}
                          stroke={band.color}
                          strokeOpacity={0.25}
                          strokeDasharray="3 3"
                          strokeWidth={1}
                          dot={false}
                          activeDot={false}
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                        <Line
                          key={`${band.key}-lower-line`}
                          dataKey={`json${index}Lower`}
                          stroke={band.color}
                          strokeOpacity={0.25}
                          strokeDasharray="3 3"
                          strokeWidth={1}
                          dot={false}
                          activeDot={false}
                          isAnimationActive={false}
                          tooltipType="none"
                        />,
                      ],
                )}
            </ComposedChart>
                        </ChartContainer>
            {refreshing ? (
              <div className="pointer-events-none absolute top-28 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-md border border-border/60 bg-background/80 px-2 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur">
                <Spinner className="size-3.5" />
                Updating…
              </div>
            ) : null}
          </div>
        )}

      {preparedAll.length > 0 ? (
        <div className="absolute inset-x-0 bottom-0 z-10 border-t border-border/60 bg-background/85 backdrop-blur">
          <div className="flex flex-nowrap items-center gap-4 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
              {preparedAll.map((item, index) => {
                const visible = !hidden[item.address];
                const color = `var(--chart-${(index % 6) + 1})`;
                return (
                  <div
                    key={item.address}
                    className="flex shrink-0 items-center gap-2 rounded-md border border-border/50 bg-background/50 px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:border-border"
                  >
                    <Checkbox
                      checked={visible}
                      onCheckedChange={(checked) =>
                        setHidden((previous) => ({
                          ...previous,
                          [item.address]: checked !== true,
                        }))
                      }
                      aria-label={`Toggle ${item.label}`}
                      style={{
                        backgroundColor: visible ? color : "transparent",
                        borderColor: color,
                        color: visible ? "var(--background)" : undefined,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onSelectToken?.(item.address)}
                      aria-label={`Open insights for ${item.label}`}
                      className="flex min-w-0 flex-col text-left"
                    >
                      <TokenDisplay
                        address={item.address}
                        meta={{
                          symbol: item.symbol,
                          name: item.name,
                          image: item.image,
                        }}
                        fallbackLabel={item.label}
                        className="max-w-48"
                      />
                      {livePrices[item.address] ? (
                        <span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                          {formatUsd(livePrices[item.address]!.price)}
                          {livePrices[item.address]!.change24h !== null ? (
                            <span
                              className={
                                (livePrices[item.address]!.change24h ?? 0) >= 0
                                  ? "text-emerald-500"
                                  : "text-destructive"
                              }
                            >
                              {(livePrices[item.address]!.change24h ?? 0) >= 0
                                ? "+"
                                : ""}
                              {(livePrices[item.address]!.change24h ?? 0).toFixed(2)}%
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </button>
                  </div>
                );
              })}
            </div>
            <div
              className="flex shrink-0 items-center gap-1.5"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Zoom in"
                className="size-9 bg-background/90 backdrop-blur"
                onClick={() => zoomFromCenter(0.7)}
              >
                <ZoomIn className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Zoom out"
                className="size-9 bg-background/90 backdrop-blur"
                onClick={() => zoomFromCenter(1.4)}
              >
                <ZoomOut className="size-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Reset zoom"
                className="size-9 bg-background/90 backdrop-blur"
                disabled={!viewDomain}
                onClick={() => setViewDomain(null)}
              >
                <RotateCcw className="size-4" />
              </Button>
            </div>
          </div>
          <p className="border-t border-border/40 px-3 py-1 font-mono text-[9px] text-muted-foreground">
            Data by Coingecko API. Verdicts and scores are ThePasar's, not
            Coingecko's.
          </p>
        </div>
      ) : null}
    </div>
  );
}

export const PriceChart = memo(PriceChartComponent);
