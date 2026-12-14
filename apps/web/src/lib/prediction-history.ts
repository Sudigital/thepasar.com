import { predictionEntryTime } from "@/lib/prediction-outcome";
import type { HistorySeries, Prediction } from "@/lib/types";

const HISTORY_ADDRESS_LIMIT = 6;
const HISTORY_MAX_LIMIT = 500;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 86_400;

export interface PredictionHistoryPlan {
  chunks: string[][];
  hourlyLimit: number | null;
  dailyLimit: number | null;
}

export function predictionHistoryPlan(
  predictions: Prediction[],
  now: number,
): PredictionHistoryPlan {
  const addresses = [...new Set(predictions.map((prediction) => prediction.address))];
  const chunks: string[][] = [];
  for (let index = 0; index < addresses.length; index += HISTORY_ADDRESS_LIMIT) {
    chunks.push(addresses.slice(index, index + HISTORY_ADDRESS_LIMIT));
  }
  if (predictions.length === 0 || addresses.length === 0) {
    return { chunks, hourlyLimit: null, dailyLimit: null };
  }
  const entries = predictions
    .map(
      (prediction) =>
        predictionEntryTime(prediction) ??
        Date.parse(prediction.createdAt) / 1_000,
    )
    .filter(Number.isFinite);
  if (entries.length === 0) {
    return { chunks, hourlyLimit: null, dailyLimit: null };
  }
  const oldestEntry = Math.min(...entries);
  const elapsed = Math.max(0, now - oldestEntry);
  const hourlyLimit = Math.min(
    HISTORY_MAX_LIMIT,
    Math.max(1, Math.ceil(elapsed / SECONDS_PER_HOUR) + 2),
  );
  const needsDaily = elapsed > hourlyLimit * SECONDS_PER_HOUR;
  const dailyLimit = needsDaily
    ? Math.min(
        HISTORY_MAX_LIMIT,
        Math.max(1, Math.ceil(elapsed / SECONDS_PER_DAY) + 2),
      )
    : null;
  return { chunks, hourlyLimit, dailyLimit };
}

export function mergePredictionHistory(
  hourly: HistorySeries[],
  daily: HistorySeries[],
  addresses: string[] = [],
): HistorySeries[] {
  const hourlyByAddress = new Map(
    hourly.map((item) => [item.address, item]),
  );
  const dailyByAddress = new Map(daily.map((item) => [item.address, item]));
  const orderedAddresses =
    addresses.length > 0
      ? [...new Set(addresses)]
      : [...new Set([...hourly, ...daily].map((item) => item.address))];
  return orderedAddresses.flatMap((address) => {
    const hourlySeries = hourlyByAddress.get(address);
    const dailySeries = dailyByAddress.get(address);
    if (!hourlySeries && !dailySeries) {
      return [];
    }
    const hourlyPoints = hourlySeries?.points ?? [];
    const oldestHourly = hourlyPoints.reduce(
      (oldest, point) => Math.min(oldest, point.time),
      Number.POSITIVE_INFINITY,
    );
    const byTime = new Map<number, HistorySeries["points"][number]>();
    for (const point of dailySeries?.points ?? []) {
      if (point.time < oldestHourly) {
        byTime.set(point.time, point);
      }
    }
    for (const point of hourlyPoints) {
      byTime.set(point.time, point);
    }
    const base = hourlySeries ?? dailySeries;
    if (!base) {
      return [];
    }
    return [
      {
        ...base,
        points: [...byTime.values()].sort(
          (left, right) => left.time - right.time,
        ),
      },
    ];
  });
}
