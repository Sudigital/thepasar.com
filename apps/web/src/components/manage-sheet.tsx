import type { FormEvent } from "react";

import { PredictionList } from "@/components/prediction-list";
import { RuleList } from "@/components/rule-list";
import { ScanCard } from "@/components/scan-card";
import { Signals } from "@/components/signals";
import { Watchlist } from "@/components/watchlist";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SavedJsonStrategy } from "@/lib/saved-strategies";
import type {
  HistorySeries,
  Prediction,
  ScanResult,
  Signal,
  TokenMeta,
  WatchAddress,
  WatchRule,
} from "@/lib/types";

export type ManageTab = "watchlist" | "signals" | "strategies" | "predictions";

export function ManageSheet({
  open,
  onOpenChange,
  tab,
  onTabChange,
  addresses,
  loading,
  signals,
  rules,
  predictions,
  prices,
  meta,
  history = [],
  pending,
  scanAddress,
  onScanAddressChange,
  scanPending,
  scanResult,
  onScanSubmit,
  onScan,
  onWatch,
  onDeleteAddress,
  onDeleteRule,
  jsonStrategies,
  onDeleteJsonStrategy,
  onAddStrategy,
  onAddPrediction,
  readOnly = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: ManageTab;
  onTabChange: (tab: ManageTab) => void;
  addresses: WatchAddress[];
  loading: boolean;
  signals: Signal[];
  rules: WatchRule[];
  predictions: Prediction[];
  prices: Record<string, number | null>;
  meta: Record<string, TokenMeta>;
  history?: HistorySeries[];
  pending: boolean;
  scanAddress: string;
  onScanAddressChange: (value: string) => void;
  scanPending: boolean;
  scanResult: ScanResult | null;
  onScanSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onScan: (address: string) => Promise<void>;
  onWatch: () => void;
  onDeleteAddress: (id: string) => void;
  onDeleteRule: (id: string) => void;
  jsonStrategies: SavedJsonStrategy[];
  onDeleteJsonStrategy: (id: string) => void;
  onAddStrategy: () => void;
  onAddPrediction: () => void;
  readOnly?: boolean;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-x-hidden overflow-y-auto sm:max-w-3xl"
      >
        <SheetHeader>
          <SheetTitle>Manage</SheetTitle>
          <SheetDescription>
            Watchlist, signals, strategies, and predictions in one place.
          </SheetDescription>
        </SheetHeader>
        <Tabs
          value={tab}
          onValueChange={(value) => onTabChange(value as ManageTab)}
          className="min-w-0 px-4 pb-8"
        >
          <TabsList className="grid w-full grid-cols-2 gap-1 sm:grid-cols-4">
            <TabsTrigger value="watchlist">Watchlist</TabsTrigger>
            <TabsTrigger value="signals">Signals</TabsTrigger>
            <TabsTrigger value="strategies">Strategies</TabsTrigger>
            <TabsTrigger value="predictions">Predictions</TabsTrigger>
          </TabsList>

          <TabsContent value="watchlist" className="mt-4 grid gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Check a token</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <form
                  onSubmit={onScanSubmit}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <Input
                    aria-label="Solana mint address"
                    value={scanAddress}
                    onChange={(event) => onScanAddressChange(event.target.value)}
                    placeholder="DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
                    spellCheck={false}
                    autoComplete="off"
                    className="h-10 flex-1 font-mono text-xs"
                  />
                  <Button type="submit" size="sm" disabled={scanPending}>
                    {scanPending ? (
                      <>
                        <Spinner data-icon="inline-start" />
                        Checking…
                      </>
                    ) : (
                      "Check token"
                    )}
                  </Button>
                </form>
                {scanResult ? (
                  <ScanCard
                    result={scanResult}
                    onWatch={readOnly ? undefined : onWatch}
                  />
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle>Your watchlist</CardTitle>
                <Badge variant="secondary">{addresses.length} tokens</Badge>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : (
                  <Watchlist
                    addresses={addresses}
                    meta={meta}
                    onScan={(address) => void onScan(address)}
                    onDelete={onDeleteAddress}
                    pending={pending}
                    readOnly={readOnly}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="signals" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle>Signals</CardTitle>
                <Badge variant="secondary">Latest 50</Badge>
              </CardHeader>
              <CardContent>
                <Signals signals={signals} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="strategies" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle>Strategies</CardTitle>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onAddStrategy}
                  disabled={readOnly}
                >
                  Add strategy
                </Button>
              </CardHeader>
              <CardContent>
                <RuleList
                  rules={rules}
                  prices={prices}
                  meta={meta}
                  onDelete={onDeleteRule}
                  pending={pending}
                  readOnly={readOnly}
                />
                {jsonStrategies.length > 0 ? (
                  <div className="mt-4 grid gap-2">
                    <p className="text-sm font-medium">Saved JSON strategies</p>
                    {jsonStrategies.map((saved) => (
                      <div
                        key={saved.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {saved.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {saved.addresses.length} token
                            {saved.addresses.length === 1 ? "" : "s"} ·{" "}
                            {new Date(saved.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onDeleteJsonStrategy(saved.id)}
                          disabled={readOnly}
                        >
                          Delete
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="predictions" className="mt-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle>Predictions</CardTitle>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onAddPrediction}
                  disabled={readOnly}
                >
                  Add prediction
                </Button>
              </CardHeader>
              <CardContent>
                <PredictionList
                  predictions={predictions}
                  prices={prices}
                  meta={meta}
                  history={history}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        <p className="px-4 pb-4 text-[10px] text-muted-foreground">
          Data by Coingecko API. Verdicts and scores are ThePasar's, not
          Coingecko's.
        </p>
      </SheetContent>
    </Sheet>
  );
}
