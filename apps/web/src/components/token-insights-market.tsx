import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCompactUsd, formatPct, formatUsd } from "@/lib/format";
import type {
  InsightReceipt,
  TokenInsightMarketContext,
  TokenInsightMover,
  TokenInsightTrending,
} from "@/lib/types";
import { cn } from "@/lib/utils";

import {
  Receipt,
  SectionError,
  Stat,
} from "@/components/token-insights-sections";

function CoinAvatar({
  image,
  symbol,
}: {
  image: string | null;
  symbol: string;
}) {
  return (
    <Avatar className="size-6">
      {image ? <AvatarImage src={image} alt="" /> : null}
      <AvatarFallback className="text-[8px]">
        {symbol.slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

function MoverTable({
  title,
  items,
}: {
  title: string;
  items: TokenInsightMover[];
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Coin</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">24h</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <span className="flex items-center gap-2">
                  <CoinAvatar image={item.image} symbol={item.symbol} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {item.symbol.toUpperCase()}
                    </span>
                    <span className="block max-w-32 truncate text-[10px] text-muted-foreground">
                      {item.name}
                    </span>
                  </span>
                </span>
              </TableCell>
              <TableCell className="text-right font-mono text-xs tabular-nums">
                {formatUsd(item.price_usd)}
              </TableCell>
              <TableCell
                className={cn(
                  "text-right font-mono text-xs tabular-nums",
                  (item.change_24h ?? 0) >= 0
                    ? "text-verdict-ok"
                    : "text-verdict-avoid",
                )}
              >
                {formatPct(item.change_24h)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function TrendingTable({ items }: { items: TokenInsightTrending[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Trending searches</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>Coin</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">24h</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-mono text-xs text-muted-foreground">
                {item.market_cap_rank ?? "–"}
              </TableCell>
              <TableCell>
                <span className="flex items-center gap-2">
                  <CoinAvatar image={item.image} symbol={item.symbol} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {item.symbol.toUpperCase()}
                    </span>
                    <span className="block max-w-32 truncate text-[10px] text-muted-foreground">
                      {item.name}
                    </span>
                  </span>
                </span>
              </TableCell>
              <TableCell className="text-right font-mono text-xs tabular-nums">
                {formatUsd(item.price_usd)}
              </TableCell>
              <TableCell
                className={cn(
                  "text-right font-mono text-xs tabular-nums",
                  (item.change_24h ?? 0) >= 0
                    ? "text-verdict-ok"
                    : "text-verdict-avoid",
                )}
              >
                {formatPct(item.change_24h)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function MarketTab({
  context,
  error,
  receipt,
}: {
  context: TokenInsightMarketContext;
  error?: string;
  receipt?: InsightReceipt;
}) {
  const global = context.global;
  const change = global?.market_cap_change_percentage_24h_usd ?? null;

  return (
    <div className="flex flex-col gap-5">
      <SectionError message={error} />

      {global ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Global market</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat
              label="Market cap"
              value={formatCompactUsd(global.total_market_cap_usd)}
            />
            <Stat
              label="24h volume"
              value={formatCompactUsd(global.total_volume_usd)}
            />
            <Stat
              label="24h change"
              value={formatPct(change)}
              tone={
                change === null
                  ? undefined
                  : change >= 0
                    ? "text-verdict-ok"
                    : "text-verdict-avoid"
              }
            />
            <Stat
              label="BTC dominance"
              value={
                global.btc_dominance != null
                  ? `${global.btc_dominance.toFixed(1)}%`
                  : "n/a"
              }
            />
            <Stat
              label="ETH dominance"
              value={
                global.eth_dominance != null
                  ? `${global.eth_dominance.toFixed(1)}%`
                  : "n/a"
              }
            />
            <Stat
              label="Active coins"
              value={global.active_cryptocurrencies?.toLocaleString() ?? "n/a"}
            />
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <MoverTable title="Top gainers" items={context.gainers} />
        <MoverTable title="Top losers" items={context.losers} />
      </div>

      <TrendingTable items={context.trending} />

      <Receipt receipt={receipt} />
    </div>
  );
}
