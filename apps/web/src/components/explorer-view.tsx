import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowUpRight,
  Check,
  Compass,
  LineChart,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { Receipt } from "@/components/token-insights-sections";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MAX_CHART_TOKENS } from "@/lib/chart";
import { errorMessage } from "@/lib/errors";
import {
  formatCompactUsd,
  formatPct,
  formatUsd,
  shortAddress,
} from "@/lib/format";
import type { ExplorerFeed, ExplorerPool, ExplorerToken } from "@/lib/types";
import { cn } from "@/lib/utils";

const QUICK_SEARCHES = ["BONK", "WIF", "FARTCOIN"];

function changeTone(value: number | null | undefined): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  return value >= 0 ? "text-verdict-ok" : "text-verdict-avoid";
}

function TokenCard({
  token,
  watched,
  watchPending,
  onDeepDive,
  onWatch,
  onOpenChart,
}: {
  token: ExplorerToken;
  watched: boolean;
  watchPending: boolean;
  onDeepDive: (address: string) => void;
  onWatch: (address: string) => void;
  onOpenChart?: () => void;
}) {
  const label = token.symbol ?? shortAddress(token.address, 4);
  const title = token.name ?? label;
  return (
    <Card className="gap-4 py-4">
      <div className="flex items-start justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-10">
            {token.image ? <AvatarImage src={token.image} alt="" /> : null}
            <AvatarFallback>{title.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{title}</p>
            <p className="truncate font-mono text-xs text-muted-foreground">
              ${label} · {shortAddress(token.address, 5)}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-sm tabular-nums">
            {formatUsd(token.price_usd)}
          </p>
          <p
            className={cn(
              "font-mono text-xs tabular-nums",
              changeTone(token.change_24h),
            )}
          >
            {formatPct(token.change_24h)}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 px-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[11px] text-muted-foreground">Liquidity</span>
          <span className="truncate font-mono text-xs tabular-nums">
            {formatCompactUsd(token.liquidity_usd)}
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[11px] text-muted-foreground">24h volume</span>
          <span className="truncate font-mono text-xs tabular-nums">
            {formatCompactUsd(token.volume_24h)}
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[11px] text-muted-foreground">
            Buys / sells
          </span>
          <span className="truncate font-mono text-xs tabular-nums">
            {token.buys_24h?.toLocaleString() ?? "–"} /{" "}
            {token.sells_24h?.toLocaleString() ?? "–"}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4">
        <Button
          type="button"
          size="sm"
          aria-label={`More info for ${label}`}
          onClick={() => onDeepDive(token.address)}
        >
          More info
          <ArrowUpRight data-icon="inline-end" />
        </Button>
        {watched ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`View ${label}`}
            onClick={() =>
              onOpenChart ? onOpenChart() : onDeepDive(token.address)
            }
          >
            <Check data-icon="inline-start" />
            View token
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`Watch ${label}`}
            disabled={watchPending}
            onClick={() => onWatch(token.address)}
          >
            <Plus data-icon="inline-start" />
            Watch
          </Button>
        )}
      </div>
    </Card>
  );
}

function PoolsTable({
  pools,
  title,
  onDeepDive,
}: {
  pools: ExplorerPool[];
  title: string;
  onDeepDive: (address: string) => void;
}) {
  if (pools.length === 0) {
    return null;
  }
  return (
    <Card className="gap-4 py-4">
      <div className="px-4">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">
          Pull a pool apart in More info: safety card, holders, momentum by
          window, and recent trades.
        </p>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pool</TableHead>
              <TableHead>DEX</TableHead>
              <TableHead className="text-right">Liquidity</TableHead>
              <TableHead className="text-right">24h volume</TableHead>
              <TableHead className="text-right">24h change</TableHead>
              <TableHead className="text-right">Buys / sells</TableHead>
              <TableHead className="text-right">More info</TableHead>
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
                  {formatCompactUsd(pool.volume_24h)}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-mono text-xs tabular-nums",
                    changeTone(pool.change_24h),
                  )}
                >
                  {formatPct(pool.change_24h)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {pool.buys_24h?.toLocaleString() ?? "–"} /{" "}
                  {pool.sells_24h?.toLocaleString() ?? "–"}
                </TableCell>
                <TableCell className="text-right">
                  {pool.base_address ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`More info for pool ${pool.name ?? pool.address}`}
                      onClick={() => onDeepDive(pool.base_address ?? "")}
                    >
                      More info
                      <ArrowUpRight data-icon="inline-end" />
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">n/a</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

function FeedSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
      <Skeleton className="h-56 w-full" />
    </div>
  );
}

export function ExplorerView({
  loadTrending,
  loadSearch,
  onDeepDive,
  onWatch,
  watched,
  onOpenChart,
  watchPending = false,
}: {
  loadTrending: (refresh?: boolean) => Promise<ExplorerFeed>;
  loadSearch: (query: string) => Promise<ExplorerFeed>;
  onDeepDive: (address: string) => void;
  onWatch: (address: string) => void;
  watched: Set<string>;
  onOpenChart?: () => void;
  watchPending?: boolean;
}) {
  const [trending, setTrending] = useState<ExplorerFeed | null>(null);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [result, setResult] = useState<{
    query: string;
    feed: ExplorerFeed;
  } | null>(null);
  const [appliedQuery, setAppliedQuery] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitOpen, setLimitOpen] = useState(false);

  const refreshTrending = useCallback(
    async (refresh = false) => {
      setTrendingLoading(true);
      setError(null);
      try {
        setTrending(await loadTrending(refresh));
      } catch (caught) {
        setError(errorMessage(caught));
      } finally {
        setTrendingLoading(false);
      }
    },
    [loadTrending],
  );

  useEffect(() => {
    void refreshTrending();
  }, [refreshTrending]);

  async function search(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      clearSearch();
      return;
    }
    setAppliedQuery(trimmed);
    setQuery(trimmed);
    setSearching(true);
    setError(null);
    try {
      setResult({ query: trimmed, feed: await loadSearch(trimmed) });
    } catch (caught) {
      setResult(null);
      setError(errorMessage(caught));
    } finally {
      setSearching(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(query);
  }

  function clearSearch() {
    setAppliedQuery(null);
    setResult(null);
    setQuery("");
    setError(null);
  }

  function retry() {
    if (appliedQuery) {
      void search(appliedQuery);
    } else {
      void refreshTrending(true);
    }
  }

  const searchingMode = appliedQuery !== null;
  const activeFeed = searchingMode ? (result?.feed ?? null) : trending;
  const activeLoading = searchingMode ? searching : trendingLoading;
  const showEmpty =
    !activeLoading &&
    activeFeed !== null &&
    activeFeed.tokens.length === 0 &&
    activeFeed.pools.length === 0;
  const atLimit = watched.size >= MAX_CHART_TOKENS;

  function handleWatch(address: string) {
    if (atLimit) {
      setLimitOpen(true);
      return;
    }
    onWatch(address);
  }

  return (
    <div className="h-svh w-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-16 pb-12 sm:px-8">
        <header className="flex flex-col gap-3">
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
            <Compass className="size-3.5" />
            Solana long-tail markets
          </div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex max-w-2xl flex-col gap-2">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Radar
              </h1>
              <p className="text-sm text-pretty text-muted-foreground">
                Search any Solana token by name, symbol, or mint. Open its full
                evidence dossier: ThePasar safety verdict, evidence hash,
                holders, pools, momentum, trades, and the CoinGecko receipt
                behind every section.
              </p>
            </div>
            {onOpenChart ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenChart}
              >
                <LineChart data-icon="inline-start" />
                Watchlist chart
              </Button>
            ) : null}
          </div>
          <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search Solana tokens"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search a token by name, symbol, or paste a mint address"
                spellCheck={false}
                autoComplete="off"
                className="h-10 w-full pl-9 font-mono text-xs"
              />
              {query.length > 0 ? (
                <button
                  type="button"
                  aria-label="Clear search input"
                  onClick={clearSearch}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
            <Button type="submit" className="h-10" disabled={searching}>
              {searching ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Searching…
                </>
              ) : (
                <>
                  <Search data-icon="inline-start" />
                  Search
                </>
              )}
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Quick search</span>
            {QUICK_SEARCHES.map((symbol) => (
              <Button
                key={symbol}
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 font-mono text-[10px]"
                disabled={searching}
                onClick={() => void search(symbol)}
              >
                {symbol}
              </Button>
            ))}
          </div>
        </header>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={retry}
              >
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {searchingMode ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-medium">
                  Results for “{appliedQuery}”
                </h2>
                {result ? (
                  <Badge variant="secondary">
                    {result.feed.tokens.length} token
                    {result.feed.tokens.length === 1 ? "" : "s"} ·{" "}
                    {result.feed.pools.length} pool
                    {result.feed.pools.length === 1 ? "" : "s"}
                  </Badge>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearSearch}
              >
                Back to trending
              </Button>
            </div>
            {activeLoading ? (
              <FeedSkeleton />
            ) : showEmpty ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>No Solana pools found</EmptyTitle>
                  <EmptyDescription>
                    Try a token symbol like BONK, or paste the full Solana mint
                    address.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : activeFeed ? (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  {activeFeed.tokens.map((token) => (
                    <TokenCard
                      key={token.address}
                      token={token}
                      watched={watched.has(token.address)}
                      watchPending={watchPending}
                      onDeepDive={onDeepDive}
                      onWatch={handleWatch}
                      onOpenChart={onOpenChart}
                    />
                  ))}
                </div>
                <PoolsTable
                  pools={activeFeed.pools}
                  title="Matching pools"
                  onDeepDive={onDeepDive}
                />
              </>
            ) : null}
          </section>
        ) : (
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-medium">Trending on Solana</h2>
                <Badge variant="secondary">Live pools</Badge>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={trendingLoading}
                onClick={() => void refreshTrending(true)}
              >
                <RefreshCw
                  data-icon="inline-start"
                  className={trendingLoading ? "animate-spin" : undefined}
                />
                Refresh
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              The long tail moving right now. Open any token or pool for the
              full insight.
            </p>
            {trendingLoading && !trending ? (
              <FeedSkeleton />
            ) : showEmpty ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>No trending Solana pools right now</EmptyTitle>
                  <EmptyDescription>
                    Refresh in a minute, or search for a token instead.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : activeFeed ? (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  {activeFeed.tokens.map((token) => (
                    <TokenCard
                      key={token.address}
                      token={token}
                      watched={watched.has(token.address)}
                      watchPending={watchPending}
                      onDeepDive={onDeepDive}
                      onWatch={handleWatch}
                      onOpenChart={onOpenChart}
                    />
                  ))}
                </div>
                <PoolsTable
                  pools={activeFeed.pools}
                  title="Trending pools"
                  onDeepDive={onDeepDive}
                />
              </>
            ) : null}
          </section>
        )}

        <footer className="flex flex-col gap-2 border-t border-border/60 pt-4">
          <p className="text-xs text-muted-foreground">
            Data by CoinGecko API. Verdicts and scores are ThePasar&apos;s, not
            CoinGecko&apos;s.
          </p>
          {activeFeed ? <Receipt receipt={activeFeed.receipt} /> : null}
          <p className="text-xs text-muted-foreground">
            Every insight shows the CoinGecko endpoint and fetch time behind
            each section.
          </p>
        </footer>
      </div>
      <Dialog open={limitOpen} onOpenChange={setLimitOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Watchlist full</DialogTitle>
            <DialogDescription>
              The chart supports {MAX_CHART_TOKENS} tokens. Remove a token from
              the watchlist to add another.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  );
}
