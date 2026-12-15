import {
  Activity,
  ArrowRight,
  Bell,
  Coins,
  Database,
  Lock,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import logo from "@/assets/thepasar-logo.svg";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LEGEND = [
  { label: "Scan", count: 1, color: "var(--chart-1)" },
  { label: "Verdict", count: 1, color: "var(--verdict-ok)" },
  { label: "Watch rule", count: 1, color: "var(--chart-3)" },
  { label: "Monitor", count: 1, color: "var(--chart-4)" },
  { label: "Signal", count: 1, color: "var(--chart-5)" },
  { label: "External", count: 1, color: "var(--muted-foreground)" },
];

function DiagramNode({
  label,
  title,
  body,
  accent,
  icon: Icon,
  className,
}: {
  label: string;
  title: string;
  body: string;
  accent: string;
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "relative z-10 w-full min-w-0 rounded-lg border border-border/80 bg-console-card/95 p-3 text-left break-words shadow-[0_10px_30px_rgba(0,0,0,0.25)] backdrop-blur transition-colors duration-200 hover:border-border",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background/60">
          <Icon className="size-3.5" style={{ color: accent }} />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[9px] font-bold tracking-[0.16em] uppercase text-muted-foreground">
            {label}
          </p>
          <h3 className="mt-0.5 text-sm font-semibold tracking-tight">
            {title}
          </h3>
        </div>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
        {body}
      </p>
    </article>
  );
}

function ExternalNode({ className }: { className?: string }) {
  return (
    <article
      className={cn(
        "relative z-10 w-full rounded-lg border border-dashed border-border/70 bg-card/50 p-2.5 text-left backdrop-blur",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <Database className="size-3.5 text-muted-foreground" />
        <span className="font-mono text-[9px] font-bold tracking-[0.14em] uppercase text-muted-foreground">
          Coingecko API
        </span>
      </div>
      <p className="mt-1 font-mono text-[9px] text-muted-foreground">
        facts stay on the server
      </p>
    </article>
  );
}

function PrivyNode({
  onLogin,
  onDemo,
  className,
}: {
  onLogin: () => void;
  onDemo: () => void;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "relative z-10 w-full min-w-0 rounded-xl border border-primary/50 bg-console-card p-3 text-center shadow-[0_0_60px_-24px_var(--primary)]",
        className,
      )}
    >
      <div className="flex items-center justify-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-primary/30 bg-background/60">
          <Lock className="size-3.5 text-primary" />
        </span>
        <div className="min-w-0 text-center">
          <p className="font-mono text-[9px] font-bold tracking-[0.16em] text-primary uppercase">
            Privy
          </p>
          <h3 className="mt-0.5 text-sm font-semibold tracking-tight">
            Start here
          </h3>
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Email or wallet. Your watchlist, rules, and signals stay tied to your
        account.
      </p>
      <Button
        size="lg"
        className="relative mt-2 h-12 w-full overflow-hidden pl-10 text-sm font-semibold shadow-[0_0_32px_-8px_var(--primary)]"
        onClick={onLogin}
      >
        <span className="absolute bottom-1.5 left-2 flex size-7 items-center justify-center rounded-full bg-primary-foreground/10">
          <ArrowRight className="size-3.5" />
        </span>
        Continue with Privy
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2 h-9 w-full text-xs"
        onClick={onDemo}
      >
        View demo (read-only)
      </Button>
      <p className="mt-1.5 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
        No login · preloaded watchlist · Privy secured
      </p>
    </article>
  );
}

type Wire = {
  id: string;
  d: string;
  color: string;
  marker: string;
};


export function SignIn({
  onLogin,
  onDemo,
}: {
  onLogin: () => void;
  onDemo: () => void;
}) {
  const graphRef = useRef<HTMLDivElement>(null);
  const privyRef = useRef<HTMLDivElement>(null);
  const externalRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const ruleRef = useRef<HTMLDivElement>(null);
  const monitorRef = useRef<HTMLDivElement>(null);
  const signalRef = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<Wire[]>([]);

  useLayoutEffect(() => {
    const container = graphRef.current;
    if (!container) return;

    const measure = () => {
      const box = container.getBoundingClientRect();
      if (box.width === 0) return;

      const rect = (ref: React.RefObject<HTMLDivElement | null>) => {
        const element = ref.current;
        if (!element) return null;
        const r = element.getBoundingClientRect();
        return {
          left: r.left - box.left,
          top: r.top - box.top,
          right: r.right - box.left,
          bottom: r.bottom - box.top,
          cx: r.left - box.left + r.width / 2,
          cy: r.top - box.top + r.height / 2,
        };
      };

      const privy = rect(privyRef);
      const external = rect(externalRef);
      const scan = rect(scanRef);
      const verdict = rect(verdictRef);
      const rule = rect(ruleRef);
      const monitor = rect(monitorRef);
      const signal = rect(signalRef);

      if (!privy || !external || !scan || !verdict || !rule || !monitor || !signal) {
        return;
      }

      setWires([
        {
          id: "privy-scan",
          d: `M ${privy.right + 4} ${privy.cy} L ${scan.left - 20} ${privy.cy} L ${scan.left - 20} ${scan.cy} L ${scan.left - 4} ${scan.cy}`,
          color: "var(--chart-1)",
          marker: "flow-gold",
        },
        {
          id: "external-scan",
          d: `M ${external.cx} ${external.bottom + 4} L ${scan.cx} ${scan.top - 4}`,
          color: "var(--muted-foreground)",
          marker: "flow-slate",
        },
        {
          id: "scan-verdict",
          d: `M ${scan.right + 4} ${scan.cy} L ${verdict.left - 4} ${verdict.cy}`,
          color: "var(--chart-1)",
          marker: "flow-gold",
        },
        {
          id: "verdict-rule",
          d: `M ${verdict.cx} ${verdict.bottom + 4} L ${rule.cx} ${rule.top - 4}`,
          color: "var(--verdict-ok)",
          marker: "flow-green",
        },
        {
          id: "rule-monitor",
          d: `M ${rule.left - 4} ${rule.cy} L ${monitor.right + 4} ${monitor.cy}`,
          color: "var(--chart-3)",
          marker: "flow-blue",
        },
        {
          id: "monitor-signal",
          d: `M ${monitor.cx} ${monitor.bottom + 4} L ${signal.cx} ${signal.top - 4}`,
          color: "var(--chart-4)",
          marker: "flow-amber",
        },
      ]);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    for (const ref of [
      privyRef,
      externalRef,
      scanRef,
      verdictRef,
      ruleRef,
      monitorRef,
      signalRef,
    ]) {
      if (ref.current) observer.observe(ref.current);
    }
    window.addEventListener("resize", measure);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <main className="relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-background">
      <div className="pointer-events-none absolute -top-40 right-0 size-[560px] rounded-full bg-primary/10 blur-3xl" />

      <header className="relative z-10 shrink-0 border-b border-border/60">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <img src={logo} alt="" className="size-5" />
          <span className="text-sm font-semibold tracking-tight">
            Pasar Watch
          </span>
          <Badge
            variant="outline"
            className="font-mono text-[9px] tracking-[0.14em] uppercase"
          >
            Evidence console
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="gap-1.5 font-mono text-[9px] tracking-[0.12em] uppercase"
          >
            <span className="size-1.5 rounded-full bg-[var(--muted-foreground)]" />
            Coingecko data
          </Badge>
          <Badge
            variant="outline"
            className="gap-1.5 font-mono text-[9px] tracking-[0.12em] uppercase"
          >
            <Lock className="size-3" />
            Privy secured
          </Badge>
        </div>
        </div>
      </header>

      <div className="relative z-10 flex min-h-0 w-full flex-1 p-3 sm:p-4 xl:p-6">
        <section className="relative flex min-h-0 w-full max-w-[1440px] flex-1 flex-col overflow-visible rounded-2xl border border-border/70 bg-console shadow-[0_24px_80px_rgba(0,0,0,0.35)] xl:mx-auto xl:overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 py-2">
          <span className="flex items-center gap-2 font-mono text-[9px] font-bold tracking-[0.16em] uppercase text-muted-foreground">
            <span className="size-1.5 rounded-full bg-[var(--chart-3)]" />
            Evidence pipeline
          </span>
          <span className="font-mono text-[9px] tracking-[0.14em] uppercase text-muted-foreground">
            Pasar Watch / 01
          </span>
        </div>

        <div className="relative grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
          <div className="canvas-grid pointer-events-none absolute inset-0" />

          <div className="relative z-10 flex min-h-0 min-w-0 flex-col justify-center gap-5 border-b border-border/60 px-6 py-8 xl:border-r xl:border-b-0 xl:px-10">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-primary uppercase">
              Solana long-tail markets
            </p>
            <h1 className="max-w-2xl text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.05] font-semibold tracking-tight text-balance">
              Know what you're buying.
            </h1>
            <p className="max-w-lg text-sm text-pretty text-muted-foreground sm:text-base xl:max-w-sm">
              Paste a Solana mint. Read the facts in plain language. Then let a
              watch rule tell you when it moves.
            </p>

            <p className="max-w-xs font-mono text-[9px] leading-relaxed tracking-[0.12em] text-muted-foreground uppercase">
              Start with Privy in the evidence map. Email or wallet; the
              Coingecko key stays on the server.
            </p>

          </div>

          <div className="relative z-10 flex min-h-[560px] min-w-0 flex-col gap-3 p-4 xl:p-6">
            <div className="flex shrink-0 items-center justify-between">
              <p className="font-mono text-[9px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
                Evidence map
              </p>
              <span className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                Schematic
              </span>
            </div>

            <div
              ref={graphRef}
              className="relative flex min-w-0 flex-1 flex-col gap-2 xl:grid xl:grid-cols-[24%_24%_10%_24%_18%] xl:grid-rows-[auto_auto_auto_auto] xl:content-between xl:items-center xl:gap-x-0 xl:gap-y-4 xl:pt-1 xl:pb-12"
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 hidden size-full overflow-visible xl:block"
              >
                <defs>
                  <marker
                    id="flow-gold"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M0 0 L6 3 L0 6 Z" fill="var(--chart-1)" />
                  </marker>
                  <marker
                    id="flow-slate"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M0 0 L6 3 L0 6 Z" fill="var(--muted-foreground)" />
                  </marker>
                  <marker
                    id="flow-green"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M0 0 L6 3 L0 6 Z" fill="var(--verdict-ok)" />
                  </marker>
                  <marker
                    id="flow-blue"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M0 0 L6 3 L0 6 Z" fill="var(--chart-3)" />
                  </marker>
                  <marker
                    id="flow-amber"
                    viewBox="0 0 6 6"
                    refX="5"
                    refY="3"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M0 0 L6 3 L0 6 Z" fill="var(--chart-4)" />
                  </marker>
                </defs>
                {wires.map((wire) => (
                  <g key={wire.id}>
                    <path
                      className="canvas-wire"
                      d={wire.d}
                      fill="none"
                      stroke={wire.color}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                    <path
                      className="canvas-edge"
                      d={wire.d}
                      fill="none"
                      stroke={wire.color}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      markerEnd={`url(#${wire.marker})`}
                    />
                  </g>
                ))}
              </svg>

              <div className="pointer-events-none absolute top-[15%] right-[0.5%] bottom-[4%] left-[18%] hidden rounded-xl border border-dashed border-border/70 xl:block">
                <span className="absolute -top-2 right-3 bg-console px-1 font-mono text-[9px] tracking-[0.14em] text-muted-foreground uppercase">
                  ThePasar safety core
                </span>
              </div>


              <div
                ref={privyRef}
                className="relative z-10 w-full xl:absolute xl:top-[33%] xl:left-[calc(-8rem-1.5rem)] xl:w-[16rem]"
              >
                <PrivyNode onLogin={onLogin} onDemo={onDemo} />
              </div>
              <div
                ref={externalRef}
                className="relative z-10 w-full min-w-0 xl:col-start-2 xl:row-start-1"
              >
                <ExternalNode />
              </div>
              <div
                ref={scanRef}
                className="relative z-10 w-full min-w-0 xl:col-start-2 xl:row-start-2"
              >
                <DiagramNode
                  label="Scan"
                  title="Paste a mint"
                  body="liquidity · top-10 ex-LP · mint + freeze · dev hold"
                  accent="var(--chart-1)"
                  icon={Coins}
                />
              </div>
              <div
                ref={verdictRef}
                className="relative z-10 w-full min-w-0 xl:col-start-4 xl:row-start-2"
              >
                <DiagramNode
                  label="Verdict"
                  title="Read the verdict"
                  body="looks_ok / caution / avoid + evidence hash"
                  accent="var(--verdict-ok)"
                  icon={ShieldCheck}
                />
              </div>
              <div
                ref={ruleRef}
                className="relative z-10 w-full min-w-0 xl:col-start-4 xl:row-start-3"
              >
                <DiagramNode
                  label="Watch rule"
                  title="Set a threshold"
                  body="price · 24h · liquidity · top-10"
                  accent="var(--chart-3)"
                  icon={Activity}
                />
              </div>
              <div
                ref={monitorRef}
                className="relative z-10 w-full min-w-0 xl:col-start-2 xl:row-start-3"
              >
                <DiagramNode
                  label="Monitor"
                  title="The edge watches"
                  body="every interval, with no tab open"
                  accent="var(--chart-4)"
                  icon={Database}
                />
              </div>
              <div
                ref={signalRef}
                className="relative z-10 w-full min-w-0 xl:col-start-2 xl:row-start-4"
              >
                <DiagramNode
                  label="Signal"
                  title="Get the signal"
                  body="app + Telegram, with rationale"
                  accent="var(--chart-5)"
                  icon={Bell}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[9px] tracking-[0.1em] text-muted-foreground uppercase">
            {LEGEND.map((item) => (
              <span key={item.label} className="flex items-center gap-1.5">
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.label} {item.count}
              </span>
            ))}
          </div>
          <p className="font-mono text-[9px] text-muted-foreground">
            Data by Coingecko API. Verdicts and scores are ThePasar's, not
            Coingecko's.
          </p>
        </div>
        </section>
      </div>
    </main>
  );
}
