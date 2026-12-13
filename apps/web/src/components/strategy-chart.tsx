import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { formatUsd } from "@/lib/format";
import type { HistoryPoint, RuleMetric, RuleOperator } from "@/lib/types";

const BAND_PCT = 0.02;

const CONFIG: ChartConfig = {
  price: { label: "Price", color: "var(--chart-1)" },
};

export function StrategyChart({
  points,
  loading,
  error,
  threshold,
  operator,
  metric,
  heightClass = "h-40",
}: {
  points: HistoryPoint[];
  loading: boolean;
  error: string | null;
  threshold: number | null;
  operator: RuleOperator;
  metric: RuleMetric;
  heightClass?: string;
}) {
  if (loading) {
    return (
      <div
        aria-live="polite"
        className={`relative flex ${heightClass} w-full items-center justify-center rounded-lg border border-dashed border-border`}
      >
        <Skeleton className="absolute inset-0 h-full w-full rounded-lg" />
        <div className="relative z-10 flex items-center gap-2 text-xs text-muted-foreground">
          <Spinner className="size-4" />
          <span>Loading price…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  const data = points
    .filter((point) => Number.isFinite(point.close) && point.close > 0)
    .map((point) => {
      const price = point.close;
      const lower = price * (1 - BAND_PCT);
      const upper = price * (1 + BAND_PCT);
      return {
        time: point.time,
        price,
        lower,
        upper,
        band: upper - lower,
      };
    });

  if (data.length < 2) {
    return (
      <div
        className={`grid ${heightClass} place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground`}
      >
        Not enough recent price history.
      </div>
    );
  }

  const lowerMin = Math.min(...data.map((point) => point.lower));
  const upperMax = Math.max(...data.map((point) => point.upper));
  const below = operator === "lt" || operator === "lte";
  const hasLevel =
    metric === "price" && threshold !== null && Number.isFinite(threshold);
  const inRange = hasLevel && threshold >= lowerMin && threshold <= upperMax;
  const min = inRange ? Math.min(lowerMin, threshold) : lowerMin;
  const max = inRange ? Math.max(upperMax, threshold) : upperMax;
  const pad = (max - min) * 0.08 || max * 0.05 || 0.000000001;
  const domain: [number, number] = [min - pad, max + pad];

  let triggerCaption: string;
  if (!hasLevel) {
    triggerCaption =
      metric === "price"
        ? "Set a price threshold to see the trigger."
        : "Price context only; this strategy triggers on a different metric.";
  } else if (inRange) {
    triggerCaption = `${below ? "Trigger below" : "Trigger above"} ${formatUsd(threshold)}`;
  } else if (threshold < lowerMin) {
    triggerCaption = `Trigger ${formatUsd(threshold)} is below the 24h range — not reached.`;
  } else {
    triggerCaption = `Trigger ${formatUsd(threshold)} is above the 24h range — not reached.`;
  }

  return (
    <>
      <ChartContainer
        config={CONFIG}
        className={`aspect-auto ${heightClass} w-full`}
        role="img"
        aria-label="Strategy price band chart"
      >
        <ComposedChart
          data={data}
          margin={{ top: 6, right: 10, bottom: 2, left: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="time"
            tickFormatter={(value: number) =>
              new Date(value * 1_000).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })
            }
            tickLine={false}
            axisLine={false}
            minTickGap={32}
            tickMargin={6}
          />
          <YAxis
            domain={domain}
            tickFormatter={(value: number) => formatUsd(value)}
            tickLine={false}
            axisLine={false}
            tickCount={4}
            width={72}
          />
          <ChartTooltip
            cursor={false}
            filterNull={false}
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => {
                  const time = payload?.[0]?.payload?.time;
                  return typeof time === "number"
                    ? new Date(time * 1_000).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "";
                }}
              />
            }
          />
          <Area
            dataKey="lower"
            stackId="band"
            stroke="none"
            fill="transparent"
            isAnimationActive={false}
            tooltipType="none"
          />
          <Area
            dataKey="band"
            stackId="band"
            stroke="none"
            fill="var(--chart-1)"
            fillOpacity={0.08}
            isAnimationActive={false}
            tooltipType="none"
          />
          <Line
            dataKey="upper"
            stroke="var(--chart-1)"
            strokeOpacity={0.25}
            strokeDasharray="3 3"
            strokeWidth={1}
            dot={false}
            isAnimationActive={false}
            tooltipType="none"
          />
          <Line
            dataKey="lower"
            stroke="var(--chart-1)"
            strokeOpacity={0.25}
            strokeDasharray="3 3"
            strokeWidth={1}
            dot={false}
            isAnimationActive={false}
            tooltipType="none"
          />
          {inRange ? (
            <>
              <ReferenceArea
                y1={below ? domain[0] : threshold}
                y2={below ? threshold : domain[1]}
                fill="var(--chart-3)"
                fillOpacity={0.05}
              />
              <ReferenceLine
                y={threshold}
                stroke="var(--chart-3)"
                strokeOpacity={0.5}
                strokeDasharray="4 4"
              />
            </>
          ) : null}
          <Line
            dataKey="price"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
      <p className="text-[11px] text-muted-foreground">
        ±2% envelope around the price line. {triggerCaption}
      </p>
    </>
  );
}
