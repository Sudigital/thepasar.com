import { SignalModeSelect } from "@/components/signal-mode-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TokenSignal } from "@/lib/types";
import type { SignalMode } from "@/lib/token-signal";

const ACTION_CLASS: Record<TokenSignal["action"], string> = {
  Buy: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
  Watch: "border-sky-500/30 bg-sky-500/10 text-sky-400",
  Avoid: "border-destructive/40 bg-destructive/10 text-destructive",
};

export function TokenSignalCard({
  signal,
  onAddRule,
  onAddPrediction,
  mode,
  onModeChange,
}: {
  signal: TokenSignal;
  onAddRule?: () => void;
  onAddPrediction?: () => void;
  mode?: SignalMode;
  onModeChange?: (mode: SignalMode) => void;
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-background/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={cn("h-5 px-1.5 text-[10px]", ACTION_CLASS[signal.action])}>
          {signal.action}
        </Badge>
        <span className="font-mono text-lg font-semibold">{signal.score}</span>
        <span className="text-xs text-muted-foreground">/100</span>
        <Badge variant="outline" className="h-5 px-1.5 text-[10px] uppercase">
          {signal.conviction} conviction
        </Badge>
        {mode && onModeChange ? (
          <div className="ml-auto flex items-center gap-1">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Mode
            </span>
            <SignalModeSelect mode={mode} onChange={onModeChange} />
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {signal.reasons.map((reason) => (
          <span key={reason}>{reason}</span>
        ))}
      </div>
      {signal.action === "Buy" ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {onAddRule ? (
            <Button type="button" variant="outline" size="sm" onClick={onAddRule}>
              Add rule
            </Button>
          ) : null}
          {onAddPrediction ? (
            <Button type="button" variant="outline" size="sm" onClick={onAddPrediction}>
              Add prediction
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
