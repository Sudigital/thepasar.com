import { useEffect, useRef } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";

import { SignalModeSelect } from "@/components/signal-mode-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { tokenTint } from "@/lib/token-colors";
import { cn } from "@/lib/utils";
import type {
  ChartBriefAction,
  ChartBriefMessage,
  ChartBriefStance,
} from "@/lib/types";
import type { SignalMode } from "@/lib/token-signal";

const STANCE_LABEL: Record<ChartBriefStance, string> = {
  buy: "Buy",
  watch: "Watch",
  review: "Review",
  "reduce-risk": "Reduce risk",
  "no-action": "No action",
};

const STANCE_CLASS: Record<ChartBriefStance, string> = {
  buy: "border-emerald-500/50 bg-emerald-500/15 text-emerald-400",
  watch: "border-emerald-500/30 bg-emerald-500/10 text-emerald-500",
  review: "border-sky-500/30 bg-sky-500/10 text-sky-400",
  "reduce-risk": "border-destructive/40 bg-destructive/10 text-destructive",
  "no-action": "border-border/70 bg-muted/40 text-muted-foreground",
};

export function ChartBriefChat({
  messages,
  loading,
  error,
  source,
  onRefresh,
  onAction,
  mode,
  onModeChange,
  onClose,
  tokenColorVars = {},
}: {
  messages: ChartBriefMessage[];
  loading: boolean;
  error: string | null;
  source: "ai" | "local" | null;
  onRefresh: () => void;
  onAction: (action: ChartBriefAction, address: string | null) => void;
  mode: SignalMode;
  onModeChange: (mode: SignalMode) => void;
  onClose?: () => void;
  tokenColorVars?: Record<string, string>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id ?? "";

  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [lastId, loading]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-2">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
          <Sparkles className="size-3.5 text-muted-foreground" />
          Chart brief
          {source ? (
            <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
              {source === "ai" ? "AI" : "Local"}
            </Badge>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="hidden text-[10px] uppercase tracking-wide text-muted-foreground sm:inline">
            Mode
          </span>
          <SignalModeSelect mode={mode} onChange={onModeChange} />
          <Button
            type="button"
            variant="outline"
            onClick={onRefresh}
            disabled={loading}
            style={{ height: 22 }}
            className="rounded-full px-2 py-0 text-[11px] font-medium [&_svg]:size-3"
          >
            <RefreshCw className={loading ? "animate-spin" : undefined} />
            Refresh
          </Button>
          {onClose ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Close chart brief"
              className="size-8 shrink-0 rounded-full sm:hidden"
              onClick={onClose}
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>
      </div>

      <div
        ref={scrollRef}
        aria-live="polite"
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
      >
        <div className="flex min-h-full flex-col justify-end gap-3">
          {messages.length === 0 && !loading ? (
            <p className="text-sm text-muted-foreground">
              Waiting for the chart brief.
            </p>
          ) : null}
          {messages.map((message) => {
            const systematic = message.role === "system";
            const accent =
              !systematic && message.tokenAddress
                ? tokenColorVars[message.tokenAddress]
                : null;
            return (
              <article
                key={message.id}
                className={cn(
                  "rounded-lg border p-3",
                  systematic
                    ? "border-border/50 bg-muted/30"
                    : "border-border/70 bg-background/50",
                  accent && "token-tint",
                )}
                style={tokenTint(accent)}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className={cn("h-5 px-1.5 text-[10px]", STANCE_CLASS[message.stance])}
                  >
                    {STANCE_LABEL[message.stance]}
                  </Badge>
                  <p className="text-sm font-medium">{message.title}</p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {message.body}
                </p>
                {message.actions.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {message.actions.map((action) => (
                      <Button
                        key={`${message.id}-${action.kind}`}
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() =>
                          onAction(action, action.address ?? message.tokenAddress ?? null)
                        }
                      >
                        {action.label}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          })}
          {loading ? (
            <div className="flex items-center gap-2 rounded-lg border border-border/50 bg-muted/30 p-3 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              Reading the latest chart snapshot...
            </div>
          ) : null}
          {error ? (
            <div className="grid gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <p className="text-xs text-destructive">{error}</p>
              <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
                Retry
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
