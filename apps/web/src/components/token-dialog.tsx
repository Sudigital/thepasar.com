import { useEffect, useState } from "react";

import { AddressForm } from "@/components/address-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { errorMessage } from "@/lib/errors";
import { MAX_CHART_TOKENS } from "@/lib/chart";
import { formatPct, formatUsd } from "@/lib/format";
import type { Recommendations, WatchAddress } from "@/lib/types";

export function TokenDialog({
  open,
  onOpenChange,
  addresses,
  pending,
  onAdd,
  onPaste,
  onRemove,
  loadRecommendations,
  readOnly = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  addresses: WatchAddress[];
  pending: boolean;
  onAdd: (address: string) => void | Promise<void>;
  onPaste: (mints: string[]) => void | Promise<void>;
  onRemove: (id: string) => void | Promise<void>;
  loadRecommendations: () => Promise<Recommendations>;
  readOnly?: boolean;
}) {
  const [data, setData] = useState<Recommendations | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (data && reload === 0) {
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const result = await loadRecommendations();
        if (active) {
          setData(result);
        }
      } catch (caught) {
        if (active) {
          setError(errorMessage(caught));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [open, data, reload]);

  const added = new Map(addresses.map((item) => [item.address, item]));
  const atLimit = addresses.length >= MAX_CHART_TOKENS;

  function retry() {
    setData(null);
    setReload((value) => value + 1);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add token</DialogTitle>
          <DialogDescription>
            Pick from AI-ranked Solana top tokens, or paste any Solana mint to
            add it to your chart.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="recommended" className="mt-2">
          <TabsList className="w-full">
            <TabsTrigger value="recommended">Recommended</TabsTrigger>
            <TabsTrigger value="paste">Custom mint</TabsTrigger>
          </TabsList>

          <TabsContent value="recommended" className="mt-3">
            {data ? (
              <div className="mb-3 flex flex-wrap gap-2">
                <Badge variant={data.sources.ai ? "default" : "outline"}>
                  {data.sources.ai ? "AI ranked" : "AI unavailable"}
                </Badge>
                <Badge variant={data.sources.coingecko ? "outline" : "destructive"}>
                  CoinGecko top
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ml-auto"
                  onClick={retry}
                >
                  Refresh
                </Button>
              </div>
            ) : null}

            {atLimit ? (
              <p className="mb-2 text-xs text-muted-foreground">
                Chart limit reached ({MAX_CHART_TOKENS}). Remove a token to add
                another.
              </p>
            ) : null}

            {loading && !data ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : error ? (
              <Alert variant="destructive">
                <AlertDescription className="flex flex-col gap-2">
                  {error}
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
            ) : data && data.items.length > 0 ? (
              <ScrollArea className="h-80 pr-3">
                <div className="flex flex-col gap-2">
                  {data.items.map((item) => {
                    const symbol = item.symbol.trim().replace(/^\$/, "");
                    const display = symbol ? `$${symbol}` : item.name;
                    const watch = added.get(item.address);
                    return (
                      <div
                        key={item.address}
                        className="flex items-start gap-3 rounded-lg border border-border/70 p-3"
                      >
                        <Avatar className="size-9">
                          {item.image ? (
                            <AvatarImage src={item.image} alt="" />
                          ) : null}
                          <AvatarFallback>
                            {display.replace(/^\$/, "").slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{display}</span>
                            {item.name && item.name.toLowerCase() !== symbol.toLowerCase() ? (
                              <span className="max-w-40 truncate text-xs text-muted-foreground">
                                {item.name}
                              </span>
                            ) : null}
                            {item.sources.includes("ai") ? (
                              <Badge>AI</Badge>
                            ) : null}
                            {item.sources.includes("coingecko") ? (
                              <Badge variant="outline">CG top</Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {item.reason}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-3 font-mono text-xs text-muted-foreground">
                            {item.priceUsd != null ? (
                              <span>{formatUsd(item.priceUsd)}</span>
                            ) : null}
                            {item.change24h != null ? (
                              <span>{formatPct(item.change24h)}</span>
                            ) : null}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={watch ? "outline" : "default"}
                          disabled={pending || (!watch && atLimit) || readOnly}
                          onClick={() =>
                            watch ? void onRemove(watch.id) : void onAdd(item.address)
                          }
                        >
                          {watch ? "Remove" : "Add"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            ) : (
              <p className="text-sm text-muted-foreground">
                No recommendations right now.
              </p>
            )}
          </TabsContent>

          <TabsContent value="paste" className="mt-3">
            <AddressForm onAdd={onPaste} pending={pending} readOnly={readOnly} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
