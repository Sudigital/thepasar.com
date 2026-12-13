import type { HistorySeries } from "@/lib/types";

export const TIMEFRAMES = ["1m", "5m", "15m", "1h", "1d"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export interface TimeframeConfig {
  api: "minute" | "hour" | "day";
  aggregate: number;
  limit: number;
  windowHours: number;
  seconds: number;
  tick: "time" | "datetime" | "date";
}

export const TIMEFRAME_CONFIG: Record<Timeframe, TimeframeConfig> = {
  "1m": { api: "minute", aggregate: 1, limit: 300, windowHours: 5, seconds: 60, tick: "time" },
  "5m": { api: "minute", aggregate: 5, limit: 300, windowHours: 5, seconds: 300, tick: "time" },
  "15m": { api: "minute", aggregate: 15, limit: 300, windowHours: 5, seconds: 900, tick: "time" },
  "1h": { api: "hour", aggregate: 1, limit: 240, windowHours: 240, seconds: 3_600, tick: "datetime" },
  "1d": { api: "day", aggregate: 1, limit: 180, windowHours: 180 * 24, seconds: 86_400, tick: "date" },
};

export function aggregateSeries(series: HistorySeries[], minutes: number): HistorySeries[] {
  const bucket = minutes * 60;
  return series.map((item) => {
    const points = [...item.points]
      .sort((a, b) => a.time - b.time)
      .reduce<HistorySeries["points"]>((acc, point) => {
        const bucketTime = Math.floor(point.time / bucket) * bucket;
        const previous = acc[acc.length - 1];
        if (previous && previous.time === bucketTime) {
          acc[acc.length - 1] = { ...point, time: bucketTime };
        } else {
          acc.push({ ...point, time: bucketTime });
        }
        return acc;
      }, []);
    return { ...item, points };
  });
}
