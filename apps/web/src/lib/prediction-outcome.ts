import type { HistoryPoint, Prediction } from "@/lib/types";

export type PredictionStatus = "Hit" | "Missed" | "Open" | "Invalid";

export interface PredictionHit {
  time: number;
  price: number;
  point: HistoryPoint | null;
}

export interface PredictionOutcome {
  status: PredictionStatus;
  entryTime: number | null;
  expiresAt: number;
  hit: PredictionHit | null;
}

export function predictionTargetInvalid(prediction: Prediction): boolean {
  const entryPrice = prediction.entryPrice;
  if (
    typeof entryPrice !== "number" ||
    !Number.isFinite(entryPrice) ||
    entryPrice <= 0
  ) {
    return false;
  }
  return prediction.direction === "up"
    ? prediction.targetPrice <= entryPrice
    : prediction.targetPrice >= entryPrice;
}

export function predictionEntryTime(prediction: Prediction): number | null {
  const created = Date.parse(prediction.createdAt) / 1_000;
  const entryAt = prediction.entryAt
    ? Date.parse(prediction.entryAt) / 1_000
    : created;
  const entryTime = Number.isFinite(entryAt) ? entryAt : created;
  return Number.isFinite(entryTime) ? entryTime : null;
}

function flowPrice(point: HistoryPoint, direction: Prediction["direction"]) {
  return direction === "up"
    ? (point.high ?? point.close)
    : (point.low ?? point.close);
}

function crossesTarget(prediction: Prediction, price: number): boolean {
  return prediction.direction === "up"
    ? price >= prediction.targetPrice
    : price <= prediction.targetPrice;
}

export function findPredictionHit(
  prediction: Prediction,
  points: HistoryPoint[],
  entryTime: number,
  expiresAt: number,
  now: number,
): HistoryPoint | null {
  const ordered = [...points].sort((left, right) => left.time - right.time);
  return (
    ordered.find(
      (point) =>
        point.time >= entryTime &&
        point.time <= Math.min(expiresAt, now) &&
        crossesTarget(prediction, flowPrice(point, prediction.direction)),
    ) ?? null
  );
}

export function resolvePredictionOutcome(
  prediction: Prediction,
  {
    price = null,
    now = Date.now() / 1_000,
    points = [],
  }: {
    price?: number | null;
    now?: number;
    points?: HistoryPoint[];
  } = {},
): PredictionOutcome {
  const entryTime = predictionEntryTime(prediction);
  const anchor =
    entryTime ?? Date.parse(prediction.createdAt) / 1_000;
  const expiresAt = anchor + prediction.horizonHours * 3_600;
  if (predictionTargetInvalid(prediction)) {
    return { status: "Invalid", entryTime, expiresAt, hit: null };
  }
  if (entryTime !== null) {
    const historical = findPredictionHit(
      prediction,
      points,
      entryTime,
      expiresAt,
      now,
    );
    if (historical) {
      return {
        status: "Hit",
        entryTime,
        expiresAt,
        hit: {
          time: historical.time,
          price: flowPrice(historical, prediction.direction),
          point: historical,
        },
      };
    }
    if (
      price !== null &&
      Number.isFinite(price) &&
      price > 0 &&
      now >= entryTime &&
      now <= expiresAt &&
      crossesTarget(prediction, price)
    ) {
      return {
        status: "Hit",
        entryTime,
        expiresAt,
        hit: { time: now, price, point: null },
      };
    }
  }
  return {
    status: now >= expiresAt ? "Missed" : "Open",
    entryTime,
    expiresAt,
    hit: null,
  };
}
