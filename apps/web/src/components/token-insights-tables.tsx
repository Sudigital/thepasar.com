import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
  formatPct,
  formatUsd,
  shortAddress,
} from "@/lib/format";
import type {
  TokenInsight,
  TokenInsightPool,
  TokenInsightTrader,
  TokenInsightTrade,
} from "@/lib/types";
import { cn } from "@/lib/utils";

import {
  Receipt,
  SectionError,
  WINDOW_LABEL,
  safeUrl,
  when,
} from "@/components/token-insights-sections";

const MOMENTUM_WINDOWS = ["m5", "m15", "m30", "h1", "h6", "h24"];

function tokenAmount(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "–";
  }
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(2)}K`;
  }
  if (Math.abs(value) >= 1) {
    return value.toFixed(2);
  }
  return value.toPrecision(4);
}

function PoolsTable({
  pools,
  window,
}: {
  pools: TokenInsightPool[];
  window: string;
}) {
  const label = WINDOW_LABEL[window] ?? window;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Pool</TableHead>
          <TableHead>DEX</TableHead>
          <TableHead className="text-right">Liquidity</TableHead>
          <TableHead className="text-right">Volume {label}</TableHead>
          <TableHead className="text-right">Change {label}</TableHead>
          <TableHead className="text-right">Buys / sells</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {pools.map((pool) => (
          <TableRow key={pool.address}>
            <TableCell className="max-w-48 truncate text-sm">
              {pool.name ?? shortAddress(pool.address, 5)}
            </TableCell>
            <TableCell>
              {pool.dex ? (
                <Badge variant="outline">{pool.dex}</Badge>
              ) : (
                <span className="text-xs text-muted-foreground">n/a</span>
              )}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {formatCompactUsd(pool.reserve_usd)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {formatCompactUsd(pool.volume_usd)}
            </TableCell>
            <TableCell
              className={cn(
                "text-right font-mono text-xs tabular-nums",
                pool.price_change_pct === null
                  ? undefined
                  : pool.price_change_pct >= 0
                    ? "text-verdict-ok"
                    : "text-verdict-avoid",
              )}
            >
              {formatPct(pool.price_change_pct)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {pool.buys ?? "–"} / {pool.sells ?? "–"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function MarketsTab({ data }: { data: TokenInsight }) {
  return (
    <div className="flex flex-col gap-3">
      <SectionError message={data.errors.pools} />
      {data.pools.length > 0 ? (
        <div className="flex flex-col gap-5">
          <PoolsTable pools={data.pools} window={data.window} />
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Momentum by window</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pool</TableHead>
                  {MOMENTUM_WINDOWS.map((window) => (
                    <TableHead key={window} className="text-right">
                      {WINDOW_LABEL[window] ?? window}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.pools.map((pool) => (
                  <TableRow key={pool.address}>
                    <TableCell className="max-w-40 truncate text-xs">
                      {pool.name ?? shortAddress(pool.address, 5)}
                    </TableCell>
                    {MOMENTUM_WINDOWS.map((window) => {
                      const momentum = pool.windows[window];
                      const change = momentum?.price_change_pct;
                      return (
                        <TableCell
                          key={`${pool.address}-${window}`}
                          className="text-right font-mono text-[10px] tabular-nums"
                        >
                          <span className="block">
                            {formatCompactUsd(momentum?.volume_usd)}
                          </span>
                          <span
                            className={cn(
                              "block",
                              change === null || change === undefined
                                ? "text-muted-foreground"
                                : change >= 0
                                  ? "text-verdict-ok"
                                  : "text-verdict-avoid",
                            )}
                          >
                            {formatPct(change)}
                          </span>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No Solana pools returned for this token.
        </p>
      )}
      <Receipt receipt={data.receipts.pools} />
    </div>
  );
}

function TradersTable({ traders }: { traders: TokenInsightTrader[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Trader</TableHead>
          <TableHead className="text-right">Realized PnL</TableHead>
          <TableHead className="text-right">Buys</TableHead>
          <TableHead className="text-right">Sells</TableHead>
          <TableHead className="text-right">Avg buy</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {traders.map((trader) => (
          <TableRow key={trader.address}>
            <TableCell className="font-mono text-xs">
              <a
                href={
                  safeUrl(trader.explorer_url) ??
                  safeUrl(`https://solscan.io/account/${trader.address}`)
                }
                target="_blank"
                rel="noreferrer"
                className="underline-offset-2 hover:underline"
              >
                {shortAddress(trader.address, 6)}
              </a>
            </TableCell>
            <TableCell
              className={cn(
                "text-right font-mono text-xs tabular-nums",
                (trader.realized_pnl_usd ?? 0) >= 0
                  ? "text-verdict-ok"
                  : "text-verdict-avoid",
              )}
            >
              {formatUsd(trader.realized_pnl_usd)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {trader.total_buy_count?.toLocaleString() ?? "n/a"}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {trader.total_sell_count?.toLocaleString() ?? "n/a"}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {formatUsd(trader.average_buy_price_usd)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function TradesTable({ trades }: { trades: TokenInsightTrade[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Time</TableHead>
          <TableHead>Side</TableHead>
          <TableHead className="text-right">USD</TableHead>
          <TableHead className="text-right">Price</TableHead>
          <TableHead>DEX</TableHead>
          <TableHead>Amounts</TableHead>
          <TableHead>Maker</TableHead>
          <TableHead>Tx</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {trades.map((trade) => (
          <TableRow
            key={`${trade.tx_hash ?? "tx"}-${trade.timestamp}-${trade.volume_usd ?? 0}`}
          >
            <TableCell className="font-mono text-xs text-muted-foreground">
              {when(trade.timestamp)}
            </TableCell>
            <TableCell>
              <Badge
                variant="outline"
                className={
                  trade.kind === "buy" ? "text-verdict-ok" : "text-verdict-avoid"
                }
              >
                {trade.kind ?? "trade"}
              </Badge>
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {formatUsd(trade.volume_usd)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs tabular-nums">
              {formatUsd(trade.price_usd)}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {trade.dex ?? "n/a"}
            </TableCell>
            <TableCell className="font-mono text-[10px] text-muted-foreground">
              {trade.from_amount != null
                ? `${tokenAmount(trade.from_amount)} ${shortAddress(trade.from_token_address ?? "", 3)}`
                : "–"}{" "}
              →{" "}
              {trade.to_amount != null
                ? `${tokenAmount(trade.to_amount)} ${shortAddress(trade.to_token_address ?? "", 3)}`
                : "–"}
            </TableCell>
            <TableCell className="font-mono text-xs">
              {trade.tx_from_address ? (
                <a
                  href={safeUrl(
                    `https://solscan.io/account/${trade.tx_from_address}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="underline-offset-2 hover:underline"
                >
                  {shortAddress(trade.tx_from_address, 4)}
                </a>
              ) : (
                "n/a"
              )}
            </TableCell>
            <TableCell className="font-mono text-xs">
              {trade.tx_hash ? (
                <a
                  href={safeUrl(
                    `https://solscan.io/tx/${encodeURIComponent(trade.tx_hash)}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="underline-offset-2 hover:underline"
                >
                  {shortAddress(trade.tx_hash, 4)}
                </a>
              ) : (
                "n/a"
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ActivityTab({ data }: { data: TokenInsight }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Top traders</h3>
        <SectionError message={data.errors.traders} />
        {data.traders.length > 0 ? (
          <TradersTable traders={data.traders} />
        ) : (
          <p className="text-sm text-muted-foreground">
            No top-trader rows for this token.
          </p>
        )}
        <Receipt receipt={data.receipts.traders} />
      </div>
      <Separator />
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">
          Recent trades · {WINDOW_LABEL[data.window] ?? data.window}
        </h3>
        <SectionError message={data.errors.trades} />
        {data.trades.length > 0 ? (
          <TradesTable trades={data.trades} />
        ) : (
          <p className="text-sm text-muted-foreground">
            No trades inside the selected window.
          </p>
        )}
        <Receipt receipt={data.receipts.trades} />
      </div>
    </div>
  );
}
