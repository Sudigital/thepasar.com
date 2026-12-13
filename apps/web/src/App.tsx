import { RulePlayground } from "@/components/rule-playground";
import { Badge } from "@/components/ui/badge";

const FACTS = [
  { label: "Runtime", value: "Cloudflare Workers · Rust" },
  { label: "Orchestration", value: "Durable Object alarms" },
  { label: "Decision engine", value: "JSON Logic in Rust" },
];

export default function App() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-12 sm:py-16">
        <header className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-semibold tracking-[0.28em] text-muted-foreground uppercase">
              ThePasar
            </span>
            <Badge variant="outline" className="font-mono text-[10px] tracking-widest uppercase">
              edge price rules
            </Badge>
          </div>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Rules that watch the market while nothing is running.
          </h1>
          <p className="max-w-2xl text-base text-pretty text-muted-foreground sm:text-lg">
            CoinGecko snapshots are normalized in Rust, evaluated with user-owned JSON, and
            monitored by a sleeping Durable Object that wakes only when it must.
          </p>
        </header>

        <RulePlayground />

        <section className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
          {FACTS.map((fact) => (
            <div key={fact.label} className="bg-card px-5 py-4">
              <dt className="text-xs tracking-wide text-muted-foreground uppercase">
                {fact.label}
              </dt>
              <dd className="mt-1 font-mono text-sm">{fact.value}</dd>
            </div>
          ))}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-6 text-xs text-muted-foreground">
          <span>
            API: <code className="font-mono">POST /api/price/evaluate</code>
          </span>
          <span>
            Monorepo: <code className="font-mono">apps/api</code> ·{" "}
            <code className="font-mono">apps/web</code>
          </span>
        </footer>
      </div>
    </main>
  );
}
