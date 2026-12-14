import { Badge } from "@/components/ui/badge";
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
import { TokenDisplay } from "@/components/token-display";
import type { TokenMeta, WatchAddress } from "@/lib/types";

export function Watchlist({
  addresses,
  meta = {},
  onScan,
  onDelete,
  pending,
}: {
  addresses: WatchAddress[];
  meta?: Record<string, TokenMeta>;
  onScan: (address: string) => void;
  onDelete: (id: string) => void;
  pending: boolean;
}) {
  if (addresses.length === 0) {
    return (
      <Empty className="mt-4 border">
        <EmptyHeader>
          <EmptyTitle>No tokens yet</EmptyTitle>
          <EmptyDescription>
            Use Add tokens to put a mint on the chart.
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
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {addresses.map((item) => (
          <TableRow key={item.id}>
            <TableCell>
              <div className="flex flex-col gap-1">
                <TokenDisplay
                  address={item.address}
                  meta={meta[item.address]}
                  fallbackLabel={item.label}
                />
                {item.label ? (
                  <Badge
                    variant="secondary"
                    className="w-fit max-w-40 truncate"
                  >
                    {item.label}
                  </Badge>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onScan(item.address)}
                  disabled={pending}
                >
                  Check
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(item.id)}
                  disabled={pending}
                >
                  Remove
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
