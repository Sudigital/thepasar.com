import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  FORECAST_MODEL_HINTS,
  FORECAST_MODEL_LABELS,
  type ForecastModelId,
} from "@/lib/prediction";

export function ForecastExplainerDialog({
  open,
  model,
  horizon,
  dismissed,
  onOpenChange,
  onDontShowAgainChange,
}: {
  open: boolean;
  model: ForecastModelId;
  horizon: number;
  dismissed: boolean;
  onOpenChange: (open: boolean) => void;
  onDontShowAgainChange: (value: boolean) => void;
}) {
  const [dontShow, setDontShow] = useState(dismissed);

  useEffect(() => {
    if (open) {
      setDontShow(dismissed);
    }
  }, [open, dismissed]);

  function close() {
    onDontShowAgainChange(dontShow);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          onOpenChange(true);
        } else {
          close();
        }
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Forecast and prediction guide</DialogTitle>
          <DialogDescription>
            {FORECAST_MODEL_LABELS[model]} · next {horizon} candles · all values
            are ranges, not guarantees.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 text-sm">
          <div className="grid gap-2 rounded-md border border-border/70 p-3">
            <p>
              <span className="font-medium">Forecast</span> is a model-computed
              range from historical candles. It is not saved and changes when
              you switch the model or horizon.
            </p>
            <p>
              <span className="font-medium">Prediction</span> is your saved call:
              direction, entry, target, and horizon. It is stored and drawn as
              the entry, target, and outcome markers.
            </p>
          </div>

          <div className="grid gap-1">
            <p className="font-medium">Model</p>
            <p className="text-muted-foreground">
              {FORECAST_MODEL_HINTS[model]}
            </p>
          </div>

          <div className="grid gap-1">
            <p className="font-medium">On the chart</p>
            <ul className="grid list-inside list-disc gap-1 text-muted-foreground">
              <li>P50 is the dotted median path.</li>
              <li>P10 and P90 are the dashed lower and upper bounds.</li>
              <li>The vertical marker separates history from the forecast.</li>
              <li>The shaded P10–P90 cone narrows or widens with expected volatility.</li>
            </ul>
          </div>

          <div className="grid gap-1">
            <p className="font-medium">Your manual prediction</p>
            <ul className="grid list-inside list-disc gap-1 text-muted-foreground">
              <li>
                <span className="text-foreground">Entry circle</span> — the price
                and time the call was saved.
              </li>
              <li>
                <span className="text-foreground">Dashed call line</span> — the
                path from entry toward the target.
              </li>
              <li>
                <span className="text-foreground">Target segment</span> — the
                price level you called when it is in range.
              </li>
              <li>
                <span className="text-foreground">Filled outcome</span> — HIT:
                price touched the target.
              </li>
              <li>
                <span className="text-foreground">Hollow outcome</span> — MISSED:
                the horizon expired without touching the target.
              </li>
              <li>
                <span className="text-foreground">Ring outcome</span> — OPEN: the
                call is still active and sits at the live price.
              </li>
            </ul>
          </div>

          <p className="text-xs text-muted-foreground">
            A forecast is a probability range from historical candles. It does
            not predict news, liquidity shocks, or execution. Data by CoinGecko
            API; forecast math is ThePasar&apos;s.
          </p>

          <div className="flex items-center gap-2">
            <Checkbox
              id="forecast-explainer-dismiss"
              checked={dontShow}
              onCheckedChange={(value) => setDontShow(value === true)}
            />
            <Label htmlFor="forecast-explainer-dismiss">
              Don&apos;t show this again
            </Label>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={close}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
