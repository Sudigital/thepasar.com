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
import {
  formatCompactUsd,
  formatDate,
  formatUsd,
  shortAddress,
} from "@/lib/format";
import type { Signal } from "@/lib/types";

export function Signals({ signals }: { signals: Signal[] }) {
  if (signals.length === 0) {
    return (
      <Empty className="mt-4 border">
        <EmptyHeader>
          <EmptyTitle>No signals yet</EmptyTitle>
          <EmptyDescription>
            When a watch rule fires, the evidence and rationale land here and in
            linked Telegram.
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
          <TableHead>Signal</TableHead>
          <TableHead className="text-right">When</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {signals.map((signal) => (
          <TableRow key={signal.id}>
            <TableCell className="align-top font-mono text-sm">
              {shortAddress(signal.address, 5)}
            </TableCell>
            <TableCell className="align-top">
              <p className="text-sm text-pretty">
                {signal.rationale ?? "Your watch rule matched."}
              </p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {formatUsd(signal.snapshot.price)} · liquidity{" "}
                {formatCompactUsd(signal.snapshot.liquidity_usd)}
              </p>
            </TableCell>
            <TableCell className="align-top text-right text-xs text-muted-foreground">
              {formatDate(signal.createdAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
