import { ExternalLink } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import type { TokenInsightRwa } from "@/lib/types";

import { Stat, safeUrl, when } from "@/components/token-insights-sections";

export function RwaTab({ rwa }: { rwa: TokenInsightRwa }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-10">
            {rwa.image ? <AvatarImage src={rwa.image} alt="" /> : null}
            <AvatarFallback>
              {(rwa.symbol ?? rwa.name).slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="text-sm font-medium">{rwa.name}</p>
            <p className="text-xs text-muted-foreground">
              {rwa.symbol ? `${rwa.symbol.toUpperCase()} · ` : ""}
              {rwa.asset_type ?? "tokenized asset"}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Asset price" value={formatUsd(rwa.market?.price_usd)} />
          <Stat
            label="Market cap"
            value={formatCompactUsd(rwa.market?.market_cap)}
          />
          <Stat
            label="24h volume"
            value={formatCompactUsd(rwa.market?.volume_24h)}
          />
          <Stat
            label="24h"
            value={formatPct(rwa.market?.change_24h)}
            tone={
              (rwa.market?.change_24h ?? 0) >= 0
                ? "text-verdict-ok"
                : "text-verdict-avoid"
            }
          />
        </div>
      </div>

      {rwa.off_hours ? (
        <div className="flex flex-col gap-3 rounded-md border border-border/60 p-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-sm font-medium">Off-hours moves</h3>
            <span className="font-mono text-[10px] text-muted-foreground">
              30d hourly · NYSE regular hours
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Open avg"
              value={
                rwa.off_hours.open_avg_abs_pct != null
                  ? `${rwa.off_hours.open_avg_abs_pct.toFixed(2)}%`
                  : "n/a"
              }
            />
            <Stat
              label="Closed avg"
              value={
                rwa.off_hours.closed_avg_abs_pct != null
                  ? `${rwa.off_hours.closed_avg_abs_pct.toFixed(2)}%`
                  : "n/a"
              }
            />
            <Stat
              label="Open max"
              value={
                rwa.off_hours.open_max_abs_pct != null
                  ? `${rwa.off_hours.open_max_abs_pct.toFixed(2)}%`
                  : "n/a"
              }
            />
            <Stat
              label="Closed max"
              value={
                rwa.off_hours.closed_max_abs_pct != null
                  ? `${rwa.off_hours.closed_max_abs_pct.toFixed(2)}%`
                  : "n/a"
              }
            />
          </div>
          {rwa.off_hours.largest_closed.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Largest closed-session moves</TableHead>
                  <TableHead className="text-right">Move</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rwa.off_hours.largest_closed.map((move) => (
                  <TableRow key={move.timestamp}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {when(move.timestamp)}
                    </TableCell>
                    <TableCell
                      className={
                        move.change_pct >= 0
                          ? "text-right font-mono text-xs text-verdict-ok tabular-nums"
                          : "text-right font-mono text-xs text-verdict-avoid tabular-nums"
                      }
                    >
                      {move.change_pct >= 0 ? "+" : ""}
                      {move.change_pct.toFixed(2)}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
          <p className="text-[10px] text-muted-foreground">
            Regular US hours in EST, weekdays; exchange holidays are not
            excluded.
          </p>
        </div>
      ) : null}

      <Separator />

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Issuers</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Token</TableHead>
              <TableHead>Issuer</TableHead>
              <TableHead>Chains</TableHead>
              <TableHead>Solana</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rwa.tokens.map((token) => (
              <TableRow key={token.id}>
                <TableCell className="text-sm">
                  {token.name ?? token.symbol ?? token.id}
                  {token.symbol ? (
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      ${token.symbol}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {token.issuer?.name ?? token.issuer?.id ?? "n/a"}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {Object.keys(token.platforms).length}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {token.solana_address
                    ? shortAddress(token.solana_address, 5)
                    : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {rwa.markets.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Markets</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Market</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Volume</TableHead>
                <TableHead>Link</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rwa.markets.map((market, index) => {
                const href = safeUrl(market.trade_url);
                return (
                  <TableRow
                    key={`${market.market ?? "market"}-${market.coin_id ?? index}`}
                  >
                    <TableCell className="text-sm">
                      {market.market ?? "Unknown market"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatUsd(market.price_usd)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCompactUsd(market.volume_usd)}
                    </TableCell>
                    <TableCell className="text-xs">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                        >
                          Trade
                          <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">n/a</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </div>
  );
}
