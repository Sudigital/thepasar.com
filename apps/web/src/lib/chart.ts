import { shortAddress } from "./format";
import type { HistorySeries } from "./types";

export interface PreparedPoint {
  time: number;
  pct: number;
}

export interface PreparedSeries {
  key: string;
  address: string;
  addressShort: string;
  label: string;
  points: PreparedPoint[];
  basePrice: number;
  lastPct: number;
  lastPrice: number;
  symbol: string | null;
  name: string | null;
  image: string | null;
}

export interface ChartExtent {
  min: number;
  max: number;
  start: number;
  end: number;
}

export interface ChartDatum {
  time: number;
  [key: string]: number | null;
}

export interface PredictionLineSample {
  time: number;
  pct: number;
}

export function clipPredictionLine({
  startTime,
  endTime,
  startPct,
  endPct,
  min,
  max,
  steps = 24,
}: {
  startTime: number;
  endTime: number;
  startPct: number;
  endPct: number;
  min: number;
  max: number;
  steps?: number;
}): PredictionLineSample[] {
  const diff = endPct - startPct;
  let clipStart = 0;
  let clipEnd = 1;
  if (Math.abs(diff) > 1e-9) {
    if (diff > 0) {
      if (startPct < min) {
        clipStart = Math.max(clipStart, (min - startPct) / diff);
      }
      if (endPct > max) {
        clipEnd = Math.min(clipEnd, (max - startPct) / diff);
      }
    } else {
      if (startPct > max) {
        clipStart = Math.max(clipStart, (max - startPct) / diff);
      }
      if (endPct < min) {
        clipEnd = Math.min(clipEnd, (min - startPct) / diff);
      }
    }
  } else if (startPct < min || startPct > max) {
    return [];
  }
  clipStart = Math.max(0, clipStart);
  clipEnd = Math.min(1, clipEnd);
  if (clipEnd <= clipStart) {
    return [];
  }
  const samples: PredictionLineSample[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const u = clipStart + ((clipEnd - clipStart) * step) / steps;
    samples.push({
      time: startTime + (endTime - startTime) * u,
      pct: startPct + diff * u,
    });
  }
  return samples;
}

export const MAX_CHART_TOKENS = 6;

export function chartWindow(
  series: HistorySeries[],
  rangeHours: number,
): { start: number; end: number } | null {
  const end = series.reduce(
    (max, item) =>
      item.points.reduce((value, point) => Math.max(value, point.time), max),
    Number.NEGATIVE_INFINITY,
  );
  return Number.isFinite(end)
    ? { start: end - rangeHours * 3_600, end }
    : null;
}

export function prepareSeries(
  series: HistorySeries[],
  labels: Record<string, string>,
  rangeHours = 24,
): PreparedSeries[] {
  const window = chartWindow(series, rangeHours);
  if (!window) {
    return [];
  }
  const cutoff = window.start;

  return series
    .flatMap((item) => {
      const points = item.points.filter(
        (point) =>
          point.time >= cutoff &&
          Number.isFinite(point.close) &&
          point.close > 0,
      );
      if (points.length < 2) {
        return [];
      }

      const base = points[0].close;
      const movement = points.map((point) => ({
        time: point.time,
        pct: (point.close / base - 1) * 100,
      }));
      const lastPoint = points[points.length - 1];
      const bareSymbol = truncateText(
        item.symbol?.trim().replace(/^\$/, "") ?? "",
        12,
      );
      const symbol = bareSymbol ? `$${bareSymbol}` : null;
      const name = item.name?.trim();
      const shortName = name ? truncateText(name, 12) : null;
      const token =
        symbol && name && bareSymbol.toLowerCase() !== name.toLowerCase()
          ? `${symbol} · ${shortName}`
          : symbol || shortName;

      return [
        {
          address: item.address,
          addressShort: shortAddress(item.address, 4),
          label:
            labels[item.address]?.trim() ||
            token ||
            shortAddress(item.address, 5),
          points: movement,
          basePrice: base,
          lastPct: movement[movement.length - 1].pct,
          lastPrice: lastPoint.close,
          symbol: item.symbol?.trim() || null,
          name: item.name?.trim() || null,
          image: item.image ?? null,
        },
      ];
    })
    .map((item, index) => ({ ...item, key: `s${index}` }));
}

export function chartExtent(series: PreparedSeries[]): ChartExtent | null {
  let min = 0;
  let max = 0;
  let start = Number.POSITIVE_INFINITY;
  let end = Number.NEGATIVE_INFINITY;

  for (const item of series) {
    for (const point of item.points) {
      min = Math.min(min, point.pct);
      max = Math.max(max, point.pct);
      start = Math.min(start, point.time);
      end = Math.max(end, point.time);
    }
  }

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }

  if (min === max) {
    min -= 1;
    max += 1;
  }
  if (start === end) {
    start -= 1;
    end += 1;
  }

  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad, start, end };
}

export function truncateText(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max
    ? `${chars.slice(0, max).join("").trimEnd()}…`
    : text;
}

export function watchlistLabels(
  addresses: Array<{ address: string; label?: string | null }>,
): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const item of addresses) {
    const label = item.label?.trim();
    if (label) {
      labels[item.address] = label;
    }
  }
  return labels;
}

export function cursorPoint(
  data: ChartDatum[],
  series: PreparedSeries[],
  index: number | string | null | undefined,
): { time: number; value: number | null } | null {
  if (index === null || index === undefined) {
    return null;
  }
  const position = Number(index);
  const row = Number.isInteger(position) ? data[position] : undefined;
  if (!row) {
    return null;
  }
  const value = series
    .map((item) => row[item.key])
    .find((entry) => typeof entry === "number");

  return {
    time: row.time,
    value: typeof value === "number" ? value : null,
  };
}

export function buildChartData(series: PreparedSeries[]): ChartDatum[] {
  const byKey = new Map(
    series.map((item) => [
      item.key,
      new Map(item.points.map((point) => [point.time, point.pct])),
    ]),
  );
  const times = [
    ...new Set(series.flatMap((item) => item.points.map((point) => point.time))),
  ].sort((left, right) => left - right);

  const last = new Map<string, number>();
  return times.map((time) => {
    const row: ChartDatum = { time };
    for (const item of series) {
      const value = byKey.get(item.key)?.get(time);
      if (typeof value === "number") {
        last.set(item.key, value);
      }
      row[item.key] = last.get(item.key) ?? null;
    }
    return row;
  });
}
