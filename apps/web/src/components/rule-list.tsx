import { Badge } from "@/components/ui/badge";
import { TokenDisplay } from "@/components/token-display";
import { Button } from "@/components/ui/button";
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
import { formatUsd } from "@/lib/format";
import {
  intervalLabel,
  ruleConditionLabel,
  ruleTriggered,
} from "@/lib/trading-view";
import type { TokenMeta, WatchRule } from "@/lib/types";

export function RuleList({
  rules,
  prices = {},
  meta = {},
  onDelete,
  pending,
  readOnly = false,
}: {
  rules: WatchRule[];
  prices?: Record<string, number | null>;
  meta?: Record<string, TokenMeta>;
  onDelete: (id: string) => void;
  pending: boolean;
  readOnly?: boolean;
}) {
  if (rules.length === 0) {
    return (
      <Empty className="mt-4 border">
        <EmptyHeader>
          <EmptyTitle>No strategies yet</EmptyTitle>
          <EmptyDescription>
            Use Add strategy to set a threshold; the monitor runs while your browser is closed.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Table className="mt-4">
      <TableHeader>
        <TableRow>
          <TableHead>Token</TableHead>
          <TableHead>Strategy</TableHead>
          <TableHead>Schedule</TableHead>
          <TableHead>Now</TableHead>
          <TableHead>JEV</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rules.map((rule) => {
          const price = prices[rule.address] ?? null;
          const triggered = ruleTriggered(rule, price);
          return (
          <TableRow key={rule.id}>
            <TableCell className="align-top">
              <TokenDisplay address={rule.address} meta={meta[rule.address]} />
            </TableCell>
            <TableCell className="align-top text-sm">
              {ruleConditionLabel(rule)}
            </TableCell>
            <TableCell className="align-top">
              <div className="flex flex-col items-start gap-1">
                <span className="text-xs text-muted-foreground">
                  {intervalLabel(rule.intervalSecs)}
                </span>
                <Badge
                  variant={rule.telegramEnabled ? "secondary" : "outline"}
                >
                  Telegram {rule.telegramEnabled ? "on" : "off"}
                </Badge>
              </div>
            </TableCell>
            <TableCell className="align-top">
              <div className="flex flex-col gap-1">
                <span className="font-mono text-xs tabular-nums">
                  {price !== null ? formatUsd(price) : "—"}
                </span>
                {triggered !== null ? (
                  <Badge
                    variant={triggered ? "destructive" : "outline"}
                  >
                    {triggered ? "Triggered" : "Armed"}
                  </Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="align-top">
              {rule.jev?.answer.type === "choice" ? (
                <Badge
                  variant={
                    rule.jev.answer.choice === "add"
                      ? "secondary"
                      : rule.jev.answer.choice === "skip"
                        ? "destructive"
                        : "outline"
                  }
                  title={`${rule.jev.model} · ${Object.entries(
                    rule.jev.answer.probabilities,
                  )
                    .map(([key, value]) => `${key} ${Math.round(value * 100)}%`)
                    .join(" · ")}`}
                >
                  {rule.jev.answer.choice}{" "}
                  {Math.round(rule.jev.answer.confidence * 100)}%
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
            </TableCell>
            <TableCell className="text-right align-top">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onDelete(rule.id)}
                disabled={pending || readOnly}
              >
                Stop
              </Button>
            </TableCell>
          </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
