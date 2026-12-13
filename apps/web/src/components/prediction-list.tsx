import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TokenDisplay } from "@/components/token-display";
import { formatDate, formatUsd } from "@/lib/format";
import type { Prediction, TokenMeta } from "@/lib/types";

function horizonLabel(hours: number): string {
  if (hours === 24) {
    return "24h";
  }
  if (hours === 168) {
    return "7d";
  }
  return "30d";
}

export function PredictionList({
  predictions,
  prices = {},
  meta = {},
}: {
  predictions: Prediction[];
  prices?: Record<string, number | null>;
  meta?: Record<string, TokenMeta>;
}) {
  if (predictions.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>No predictions yet</EmptyTitle>
          <EmptyDescription>
            Use + → Add prediction to save a price call.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Token</TableHead>
          <TableHead>Call</TableHead>
          <TableHead>Target</TableHead>
          <TableHead>Horizon</TableHead>
          <TableHead>Now</TableHead>
          <TableHead>JEV</TableHead>
          <TableHead className="text-right">Added</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {predictions.map((prediction) => {
          const price = prices[prediction.address] ?? null;
          const hit =
            price !== null &&
            (prediction.direction === "up"
              ? price >= prediction.targetPrice
              : price <= prediction.targetPrice);
          const expiresAt =
            Date.parse(prediction.createdAt) / 1000 +
            prediction.horizonHours * 3600;
          const status = hit
            ? "Hit"
            : Date.now() / 1000 >= expiresAt
              ? "Missed"
              : "Open";
          return (
          <TableRow key={prediction.id}>
            <TableCell className="align-top">
              <div className="flex flex-col gap-1">
                <TokenDisplay
                  address={prediction.address}
                  meta={meta[prediction.address]}
                />
                {prediction.note ? (
                  <span className="max-w-48 truncate text-xs text-muted-foreground">
                    {prediction.note}
                  </span>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="align-top">
              <Badge
                variant={prediction.direction === "up" ? "secondary" : "outline"}
              >
                {prediction.direction === "up" ? "Up" : "Down"}
              </Badge>
            </TableCell>
            <TableCell className="align-top font-mono text-sm tabular-nums">
              {formatUsd(prediction.targetPrice)}
            </TableCell>
            <TableCell className="align-top text-sm">
              {horizonLabel(prediction.horizonHours)}
            </TableCell>
            <TableCell className="align-top">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-xs tabular-nums">
                  {price !== null ? formatUsd(price) : "—"}
                </span>
                {price !== null ? (
                  <Badge
                    variant={
                      status === "Hit"
                        ? "secondary"
                        : status === "Missed"
                          ? "destructive"
                          : "outline"
                    }
                  >
                    {status}
                  </Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="align-top">
              {prediction.jev?.answer.type === "noul" ? (
                <Badge
                  variant={
                    prediction.jev.answer.noul >= 0.6
                      ? "secondary"
                      : prediction.jev.answer.noul >= 0.4
                        ? "outline"
                        : "destructive"
                  }
                  title={prediction.jev.model}
                >
                  JEV {Math.round(prediction.jev.answer.noul * 100)}%
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
            </TableCell>
            <TableCell className="align-top text-right text-xs text-muted-foreground">
              {formatDate(prediction.createdAt)}
            </TableCell>
          </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
