import {
  resolvePredictionOutcome,
  type PredictionStatus,
} from "@/lib/prediction-outcome";
import type { HistoryPoint, Prediction } from "@/lib/types";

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
  const outcome = resolvePredictionOutcome(prediction, {
    price: currentPrice ?? null,
    now,
    points,
  });
  if (outcome.status === "Invalid" || outcome.entryTime === null) {
    return null;
  }
  const entryTime = outcome.entryTime;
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

  const expiresAt = outcome.expiresAt;
  const targetPrice = prediction.targetPrice;
  const targetPct = (targetPrice / basePrice - 1) * 100;
  const entryPct = (entryPrice / basePrice - 1) * 100;
  const hit = outcome.hit;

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
