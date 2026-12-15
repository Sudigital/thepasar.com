import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCompactUsd } from "@/lib/format";
import type { MarginBand, SafetyMargin } from "@/lib/types";
import { cn } from "@/lib/utils";

const BAND_STYLE: Record<MarginBand, { label: string; tone: string }> = {
  ok: {
    label: "OK",
    tone: "border-verdict-ok/40 text-verdict-ok",
  },
  caution: {
    label: "Caution",
    tone: "border-verdict-caution/40 text-verdict-caution",
  },
  avoid: {
    label: "Avoid",
    tone: "border-verdict-avoid/40 text-verdict-avoid",
  },
  unknown: {
    label: "Unknown",
    tone: "border-verdict-unknown/40 text-verdict-unknown",
  },
};

function formatValue(margin: SafetyMargin): string {
  if (margin.unit === "status") {
    if (margin.band === "avoid") {
      return "Live";
    }
    if (margin.band === "ok") {
      return "Renounced";
    }
    return "n/a";
  }
  if (margin.value === null || margin.value === undefined) {
    return "n/a";
  }
  switch (margin.unit) {
    case "usd":
      return formatCompactUsd(margin.value);
    case "pct":
      return `${margin.value.toFixed(1)}%`;
    case "score":
      return `${margin.value.toFixed(0)} / 100`;
    case "days":
      return `${margin.value.toFixed(1)} days`;
    default:
      return String(margin.value);
  }
}

export function SafetyMarginCard({ margins }: { margins?: SafetyMargin[] }) {
  const rows = margins ?? [];
  return (
    <Card aria-label="Verdict margin">
      <CardHeader>
        <CardTitle className="text-base">What flips this verdict</CardTitle>
        <CardDescription>
          Distance from each ThePasar safety threshold, computed from the same
          facts as the evidence hash.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Verdict margins are unavailable for this scan.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((margin) => {
              const style = BAND_STYLE[margin.band];
              return (
                <li
                  key={margin.metric}
                  className="flex flex-col gap-1.5 rounded-lg border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {margin.label}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn("text-[11px]", style.tone)}
                      >
                        {style.label}
                      </Badge>
                    </div>
                    <span className="font-mono text-sm tabular-nums">
                      {formatValue(margin)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {margin.summary}
                  </p>
                  {margin.improving ? (
                    <p className="text-xs text-muted-foreground">
                      {margin.improving.summary}
                    </p>
                  ) : null}
                  {margin.worsening ? (
                    <p className="text-xs text-muted-foreground">
                      {margin.worsening.summary}
                    </p>
                  ) : null}
                  {margin.required_action ? (
                    <p className="text-xs font-medium text-verdict-avoid">
                      {margin.required_action}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
      <CardFooter className="text-xs text-muted-foreground">
        Thresholds are ThePasar rules. Data by Coingecko API.
      </CardFooter>
    </Card>
  );
}
