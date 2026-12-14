import { useEffect, useState, type FormEvent } from "react";

import { JevPreview } from "@/components/jev-preview";
import { TokenDisplay } from "@/components/token-display";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errorMessage } from "@/lib/errors";
import type {
  JevDecision,
  PredictionDirection,
  TokenMeta,
  WatchAddress,
} from "@/lib/types";

const HORIZONS = [
  { value: "24", label: "24 hours" },
  { value: "168", label: "7 days" },
  { value: "720", label: "30 days" },
];

export interface CreatePredictionInput {
  address: string;
  direction: PredictionDirection;
  targetPrice: number;
  entryPrice?: number;
  horizonHours: number;
  note?: string;
}

export function PredictionForm({
  addresses,
  onCreate,
  onPreview,
  pending,
  initialAddress,
  prices = {},
  meta = {},
}: {
  addresses: WatchAddress[];
  onCreate: (input: CreatePredictionInput) => Promise<void>;
  onPreview?: (input: CreatePredictionInput) => Promise<JevDecision>;
  pending: boolean;
  initialAddress?: string | null;
  prices?: Record<string, number | null>;
  meta?: Record<string, TokenMeta>;
}) {
  const [address, setAddress] = useState(
    initialAddress && addresses.some((item) => item.address === initialAddress)
      ? initialAddress
      : (addresses[0]?.address ?? ""),
  );
  const [direction, setDirection] = useState<PredictionDirection>("up");
  const [target, setTarget] = useState("");
  const [horizon, setHorizon] = useState("168");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<JevDecision | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewPending, setPreviewPending] = useState(false);

  useEffect(() => {
    if (
      initialAddress &&
      addresses.some((item) => item.address === initialAddress)
    ) {
      setAddress(initialAddress);
    }
  }, [initialAddress, addresses]);

  useEffect(() => {
    if (!addresses.some((item) => item.address === address)) {
      setAddress(addresses[0]?.address ?? "");
    }
  }, [address, addresses]);

  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
  }, [address, direction, target, horizon, note]);

  function buildInput(): CreatePredictionInput | null {
    if (!address) {
      setError("Add a token to the watchlist first.");
      return null;
    }
    const targetPrice = Number(target);
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
      setError("Enter a positive target price.");
      return null;
    }
    const entryPrice = prices[address];
    if (
      typeof entryPrice === "number" &&
      Number.isFinite(entryPrice) &&
      entryPrice > 0
    ) {
      if (direction === "up" && targetPrice <= entryPrice) {
        setError("An up target must be above the current price.");
        return null;
      }
      if (direction === "down" && targetPrice >= entryPrice) {
        setError("A down target must be below the current price.");
        return null;
      }
    }
    return {
      address,
      direction,
      targetPrice,
      ...(typeof entryPrice === "number" &&
      Number.isFinite(entryPrice) &&
      entryPrice > 0
        ? { entryPrice }
        : {}),
      horizonHours: Number(horizon),
      note: note.trim() || undefined,
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = buildInput();
    if (!input) {
      return;
    }

    setError(null);
    try {
      await onCreate(input);
      setTarget("");
      setNote("");
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function previewDecision() {
    if (!onPreview) {
      return;
    }
    const input = buildInput();
    if (!input) {
      return;
    }
    setError(null);
    setPreviewPending(true);
    setPreviewError(null);
    try {
      setPreview(await onPreview(input));
    } catch (caught) {
      setPreviewError(errorMessage(caught));
    } finally {
      setPreviewPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-4">
      <div className="grid gap-2">
        <Label htmlFor="prediction-address">Token</Label>
        <Select
          value={address}
          onValueChange={setAddress}
          disabled={addresses.length === 0}
        >
          <SelectTrigger id="prediction-address" className="w-full">
            {address ? (
              <TokenDisplay
                address={address}
                meta={meta[address]}
                fallbackLabel={
                  addresses.find((item) => item.address === address)?.label
                }
                showIcon
              />
            ) : (
              <SelectValue placeholder="Add a token first" />
            )}
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {addresses.map((item) => (
                <SelectItem key={item.id} value={item.address}>
                  <TokenDisplay
                    address={item.address}
                    meta={meta[item.address]}
                    fallbackLabel={item.label}
                    showIcon
                  />
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-2">
        <Label>Call</Label>
        <ToggleGroup
          type="single"
          value={direction}
          onValueChange={(value) => {
            if (value === "up" || value === "down") {
              setDirection(value);
            }
          }}
          variant="outline"
          className="w-full"
        >
          <ToggleGroupItem value="up" className="flex-1">
            Up
          </ToggleGroupItem>
          <ToggleGroupItem value="down" className="flex-1">
            Down
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="prediction-target">Target price (USD)</Label>
        <Input
          id="prediction-target"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          inputMode="decimal"
          placeholder="0.005"
          className="font-mono text-sm"
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="prediction-horizon">Horizon</Label>
        <Select value={horizon} onValueChange={setHorizon}>
          <SelectTrigger id="prediction-horizon" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {HORIZONS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="prediction-note">Note (optional)</Label>
        <Textarea
          id="prediction-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          placeholder="Why this call?"
          className="resize-y"
        />
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {previewError ? (
        <Alert variant="destructive">
          <AlertDescription>{previewError}</AlertDescription>
        </Alert>
      ) : null}
      {preview ? <JevPreview decision={preview} /> : null}
      {!preview ? (
        <p className="text-xs text-muted-foreground">
          JEV is ThePasar&apos;s pre-save review: a 0–100% probability the call
          lands, not a CoinGecko field.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {onPreview ? (
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => void previewDecision()}
            disabled={pending || previewPending || addresses.length === 0}
          >
            {previewPending ? (
              <>
                <Spinner data-icon="inline-start" />
                Reading JEV…
              </>
            ) : (
              "JEV preview"
            )}
          </Button>
        ) : null}
        <Button
          type="submit"
          className="flex-1"
          disabled={pending || addresses.length === 0}
        >
          {pending ? (
            <>
              <Spinner data-icon="inline-start" />
              Saving…
            </>
          ) : (
            "Add prediction"
          )}
        </Button>
      </div>
    </form>
  );
}
