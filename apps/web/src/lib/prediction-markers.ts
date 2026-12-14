import type { HistoryPoint, Prediction } from "@/lib/types";
import type { PredictionStatus } from "@/lib/trading-view";

export interface PredictionMarker {
  id: string;
  address: string;
  direction: Prediction["direction"];
  entryTime: number;
  entryPrice: number;
  entryPct: number;
  targetPrice: number;
  targetPct: number;
  expiresAt: number;
  status: PredictionStatus;
  outcomeTime: number;
  outcomePrice: number;
  outcomePct: number;
  entryApproximate: boolean;
}

function flowPrice(point: HistoryPoint, direction: Prediction["direction"]) {
  return direction === "up"
    ? (point.high ?? point.close)
    : (point.low ?? point.close);
}

export function buildPredictionMarker(
  prediction: Prediction,
  points: HistoryPoint[],
  basePrice: number,
  now = Date.now() / 1_000,
  currentPrice?: number | null,
): PredictionMarker | null {
  if (!(basePrice > 0) || points.length === 0) {
    return null;
  }
  const created = Date.parse(prediction.createdAt) / 1_000;
  const entryAt = prediction.entryAt
    ? Date.parse(prediction.entryAt) / 1_000
    : created;
  const entryTime = Number.isFinite(entryAt) ? entryAt : created;
  if (!Number.isFinite(entryTime)) {
    return null;
  }
  const ordered = [...points].sort((left, right) => left.time - right.time);

  let entryPrice =
    prediction.entryPrice !== undefined &&
    prediction.entryPrice !== null &&
    Number.isFinite(prediction.entryPrice) &&
    prediction.entryPrice > 0
      ? prediction.entryPrice
      : null;
  let entryApproximate = entryPrice === null;
  if (entryPrice === null) {
    const before = ordered.filter((point) => point.time <= entryTime).at(-1);
    const after = ordered.find((point) => point.time >= entryTime);
    const point = before ?? after;
    if (!point) {
      return null;
    }
    entryPrice = point.close;
  }

  const expiresAt = entryTime + prediction.horizonHours * 3_600;
  const targetPrice = prediction.targetPrice;
  const targetPct = (targetPrice / basePrice - 1) * 100;
  const entryPct = (entryPrice / basePrice - 1) * 100;
  const path = ordered.filter(
    (point) => point.time >= entryTime && point.time <= Math.min(expiresAt, now),
  );
  const hit = path.find(
    (point) =>
      prediction.direction === "up"
        ? flowPrice(point, prediction.direction) >= targetPrice
        : flowPrice(point, prediction.direction) <= targetPrice,
  );

  if (hit) {
    return {
      id: prediction.id,
      address: prediction.address,
      direction: prediction.direction,
      entryTime,
      entryPrice,
      entryPct,
      targetPrice,
      targetPct,
      expiresAt,
      status: "Hit",
      outcomeTime: hit.time,
      outcomePrice: targetPrice,
      outcomePct: targetPct,
      entryApproximate,
    };
  }

  const last = ordered.filter((point) => point.time <= now).at(-1);
  const expired = now >= expiresAt;
  if (expired) {
    const missPoint =
      ordered.filter((point) => point.time <= expiresAt).at(-1) ?? last;
    const outcomePrice = missPoint?.close ?? entryPrice;
    return {
      id: prediction.id,
      address: prediction.address,
      direction: prediction.direction,
      entryTime,
      entryPrice,
      entryPct,
      targetPrice,
      targetPct,
      expiresAt,
      status: "Missed",
      outcomeTime: expiresAt,
      outcomePrice,
      outcomePct: (outcomePrice / basePrice - 1) * 100,
      entryApproximate,
    };
  }
  const outcomePrice =
    currentPrice !== undefined &&
    currentPrice !== null &&
    Number.isFinite(currentPrice) &&
    currentPrice > 0
      ? currentPrice
      : (last?.close ?? entryPrice);
  return {
    id: prediction.id,
    address: prediction.address,
    direction: prediction.direction,
    entryTime,
    entryPrice,
    entryPct,
    targetPrice,
    targetPct,
    expiresAt,
    status: "Open",
    outcomeTime: now,
    outcomePrice,
    outcomePct: (outcomePrice / basePrice - 1) * 100,
    entryApproximate,
  };
}
