import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";

import { SafetyMarginCard } from "@/components/safety-margin";
import { ScanCard } from "@/components/scan-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  formatDate,
  formatPct,
  formatUsd,
  shortAddress,
} from "@/lib/format";
import { tokenTint } from "@/lib/token-colors";
import type {
  InsightReceipt,
  SafetyVerdict,
  TokenInsight,
  TokenInsightNews,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const VERDICT_LABEL: Record<SafetyVerdict, string> = {
  looks_ok: "Looks OK",
  caution: "Caution",
  avoid: "Avoid",
  unknown: "Unknown",
};

const VERDICT_TONE: Record<SafetyVerdict, string> = {
  looks_ok: "text-verdict-ok",
  caution: "text-verdict-caution",
  avoid: "text-verdict-avoid",
  unknown: "text-verdict-unknown",
};

export const WINDOW_LABEL: Record<string, string> = {
  m5: "5m",
  m15: "15m",
  m30: "30m",
  h1: "1h",
  h6: "6h",
  h24: "24h",
};

export function safeUrl(value: string | null | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export function when(seconds: number | null | undefined): string {
  if (!seconds) {
    return "n/a";
  }
  return formatDate(new Date(seconds * 1000).toISOString());
}

export function Receipt({
  receipt,
  className,
}: {
  receipt?: InsightReceipt;
  className?: string;
}) {
  if (!receipt) {
    return null;
  }
  return (
    <p
      className={cn(
        "font-mono text-[10px] leading-relaxed break-all text-muted-foreground",
        className,
      )}
    >
      CoinGecko · {receipt.endpoint} · fetched {when(receipt.fetched_at)}
    </p>
  );
}

export function friendlySectionError(message: string): string {
  const upstream = message.match(/CoinGecko returned HTTP (\d+)(.*)/i);
  if (!upstream) {
    return message;
  }
  const status = upstream[1];
  const detail = upstream[2] ?? "";
  if (status === "404" || /not found/i.test(detail)) {
    return "CoinGecko has no data for this section for this token.";
  }
  if (status === "429") {
    return "CoinGecko rate limit reached. Try again shortly.";
  }
  return `CoinGecko data is temporarily unavailable (HTTP ${status}).`;
}

export function SectionError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <Alert variant="destructive">
      <AlertDescription>{friendlySectionError(message)}</AlertDescription>
    </Alert>
  );
}

export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className={cn("truncate font-mono text-sm tabular-nums", tone)}>
        {value}
      </span>
    </div>
  );
}

export function Summary({
  data,
  accent,
}: {
  data: TokenInsight;
  accent?: string;
}) {
  const token = data.token;
  const market = data.market;
  const verdict = data.safety?.verdict;
  const title = token?.name ?? token?.symbol ?? shortAddress(data.address, 5);
  const change = market?.change_24h ?? null;

  return (
    <Card
      className={accent ? "token-tint" : undefined}
      style={tokenTint(accent)}
    >
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-12">
              {token?.image ? <AvatarImage src={token.image} alt="" /> : null}
              <AvatarFallback>
                {(token?.symbol ?? title).slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                <span className="truncate">{title}</span>
                {token?.symbol ? (
                  <span className="font-mono text-sm text-muted-foreground">
                    ${token.symbol}
                  </span>
                ) : null}
                {token?.gt_verified ? (
                  <Badge variant="secondary">GT verified</Badge>
                ) : null}
              </CardTitle>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {shortAddress(data.address, 6)}
                {data.safety?.evidence_hash
                  ? ` · evidence ${data.safety.evidence_hash.slice(0, 12)}…`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            {verdict ? (
              <Badge variant="outline" className={VERDICT_TONE[verdict]}>
                {VERDICT_LABEL[verdict]} · ThePasar
              </Badge>
            ) : null}
            <span className="font-mono text-xs text-muted-foreground">
              {data.timeframe} window · {WINDOW_LABEL[data.window] ?? data.window}
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          <Stat label="Price" value={formatUsd(market?.price_usd)} />
          <Stat
            label="24h"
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
            label="Market cap"
            value={formatCompactUsd(market?.market_cap)}
          />
          <Stat label="Volume" value={formatCompactUsd(market?.volume_24h)} />
          <Stat
            label="Liquidity"
            value={formatCompactUsd(market?.liquidity_usd)}
          />
          <Stat
            label="GT score"
            value={
              data.safety?.evidence.gt_score != null
                ? Math.round(data.safety.evidence.gt_score)
                : "n/a"
            }
          />
          <Stat
            label="Holders"
            value={
              data.holders?.count != null
                ? data.holders.count.toLocaleString()
                : "n/a"
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}

function NewsList({ news }: { news: TokenInsightNews[] }) {
  if (news.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No CoinGecko news for this token.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {news.map((item) => (
        <a
          key={`${item.url}-${item.posted_at}`}
          href={safeUrl(item.url)}
          target="_blank"
          rel="noreferrer"
          className="flex gap-3 rounded-md border border-border/60 p-2 transition-colors hover:border-border"
        >
          {item.image ? (
            <img
              src={item.image}
              alt=""
              loading="lazy"
              className="h-14 w-20 shrink-0 rounded object-cover"
            />
          ) : null}
          <span className="flex min-w-0 flex-col gap-1">
            <span className="line-clamp-2 text-sm font-medium">{item.title}</span>
            <span className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              {item.source ?? item.author ? (
                <span>{item.source ?? item.author}</span>
              ) : null}
              <span>{when(item.posted_at)}</span>
              <ExternalLink className="size-3" />
            </span>
          </span>
        </a>
      ))}
    </div>
  );
}

export function OverviewTab({ data }: { data: TokenInsight }) {
  const token = data.token;
  const market = data.market;
  const links: { label: string; href: string }[] = [];
  const website = safeUrl(token?.websites[0]);
  if (website) {
    links.push({ label: "Website", href: website });
  }
  const twitter = token?.twitter
    ? safeUrl(`https://x.com/${encodeURIComponent(token.twitter)}`)
    : undefined;
  if (twitter) {
    links.push({ label: "X", href: twitter });
  }
  const telegram = token?.telegram
    ? safeUrl(`https://t.me/${encodeURIComponent(token.telegram)}`)
    : undefined;
  if (telegram) {
    links.push({ label: "Telegram", href: telegram });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Context</h3>
          {token?.description ? (
            <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {token.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              No description from CoinGecko.
            </p>
          )}
          {token && token.categories.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {token.categories.map((category) => (
                <Badge key={category} variant="secondary">
                  {category}
                </Badge>
              ))}
            </div>
          ) : null}
          {links.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {link.label}
                  <ExternalLink className="size-3" />
                </a>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Market detail</h3>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">FDV</dt>
              <dd className="font-mono tabular-nums">
                {formatCompactUsd(market?.fdv)}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">24h high</dt>
              <dd className="font-mono tabular-nums">
                {formatUsd(market?.high_24h)}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">24h low</dt>
              <dd className="font-mono tabular-nums">
                {formatUsd(market?.low_24h)}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">Pool age</dt>
              <dd className="font-mono tabular-nums">
                {market?.pool_age_days != null
                  ? `${market.pool_age_days.toFixed(1)}d`
                  : "n/a"}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">24h buys</dt>
              <dd className="font-mono tabular-nums">
                {market?.buys_24h?.toLocaleString() ?? "n/a"}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-[11px] text-muted-foreground">24h sells</dt>
              <dd className="font-mono tabular-nums">
                {market?.sells_24h?.toLocaleString() ?? "n/a"}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <Separator />

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Headlines</h3>
        <NewsList news={data.news} />
        <SectionError message={data.errors.news} />
        <Receipt receipt={data.receipts.news} />
      </div>
      <Receipt receipt={data.receipts.market} />
    </div>
  );
}

 export function SafetyTab({
  data,
  alertEvidenceHash = null,
}: {
  data: TokenInsight;
  alertEvidenceHash?: string | null;
}) {
   const holders = data.holders;
   const distribution = holders?.distribution;
   const scoreOrder = ["pool", "transaction", "creation", "info", "holders"];
  const subScores = Object.entries(data.token?.gt_score_details ?? {}).sort(
    ([left], [right]) =>
      (scoreOrder.indexOf(left) + 1 || scoreOrder.length + 1) -
      (scoreOrder.indexOf(right) + 1 || scoreOrder.length + 1),
  );

  return (
    <div className="flex flex-col gap-4">
      {alertEvidenceHash ? (
        <Alert>
          <AlertDescription className="flex flex-col gap-2">
            <p className="font-medium">Linked alert evidence</p>
            <p className="font-mono text-xs break-all">{alertEvidenceHash}</p>
            <p className="text-xs text-muted-foreground">
              This hash came with the alert link. The live scan below may
              refresh its evidence.
            </p>
            {data.safety &&
            data.safety.evidence_hash !== alertEvidenceHash ? (
              <p className="text-xs text-muted-foreground">
                Live scan evidence:{" "}
                <span className="font-mono break-all">
                  {data.safety.evidence_hash}
                </span>
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {data.safety ? (
        <>
          <ScanCard result={data.safety} receipts={data.receipts} />
          <SafetyMarginCard margins={data.safety.margins} />
        </>
      ) : null}
      <SectionError message={data.errors.holders} />

      {subScores.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">GT score detail</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {subScores.map(([label, value]) => (
              <Stat
                key={label}
                label={label.charAt(0).toUpperCase() + label.slice(1)}
                value={`${value.toFixed(1)} / 100`}
              />
            ))}
          </div>
        </div>
      ) : null}

      {holders ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium">Holders</h3>
              <p className="text-xs text-muted-foreground">
                {holders.count != null
                  ? `${holders.count.toLocaleString()} holders`
                  : "Holder count unavailable"}
                {holders.top_10_pct != null
                  ? ` · top 10 ${holders.top_10_pct.toFixed(1)}%`
                  : ""}
              </p>
            </div>
            {holders.updated_at ? (
              <span className="font-mono text-[10px] text-muted-foreground">
                updated {when(holders.updated_at)}
              </span>
            ) : null}
          </div>

          {distribution ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat
                label="Top 10"
                value={
                  distribution.top_10 != null
                    ? `${distribution.top_10.toFixed(1)}%`
                    : "n/a"
                }
              />
              <Stat
                label="11–20"
                value={
                  distribution.next_10 != null
                    ? `${distribution.next_10.toFixed(1)}%`
                    : "n/a"
                }
              />
              <Stat
                label="21–40"
                value={
                  distribution.next_20 != null
                    ? `${distribution.next_20.toFixed(1)}%`
                    : "n/a"
                }
              />
              <Stat
                label="Rest"
                value={
                  distribution.rest != null
                    ? `${distribution.rest.toFixed(1)}%`
                    : "n/a"
                }
              />
            </div>
          ) : null}

          {holders.top.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Wallet</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {holders.top.map((holder) => (
                  <TableRow key={`${holder.rank ?? "x"}-${holder.address}`}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {holder.rank ?? "–"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {holder.label ?? shortAddress(holder.address, 6)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {holder.percentage != null
                        ? `${holder.percentage.toFixed(2)}%`
                        : "n/a"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {formatCompactUsd(holder.value_usd)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">
              Top holder rows are unavailable for this token.
            </p>
          )}
          <Receipt receipt={data.receipts.holders} />
        </div>
      ) : null}

      <Receipt receipt={data.receipts.safety} />
    </div>
  );
}
