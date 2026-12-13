import { useState, type FormEvent } from "react";
import { Loader2, Play, Radio } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, evaluatePrice, type PriceEvaluation } from "@/lib/api";
import {
  formatCompactMoney,
  formatMoney,
  formatPercent,
  formatTimestamp,
} from "@/lib/format";

const PRESETS: ReadonlyArray<{ label: string; rule: unknown }> = [
  {
    label: "24h drop ≥ 5%",
    rule: { "<=": [{ var: "change_24h" }, -5] },
  },
  {
    label: "Price below 150",
    rule: { "<": [{ var: "price" }, 150] },
  },
  {
    label: "Dip & threshold",
    rule: {
      and: [
        { "<=": [{ var: "change_24h" }, -5] },
        { "<": [{ var: "price" }, 150] },
      ],
    },
  },
];

const INITIAL_RULE = JSON.stringify(PRESETS[0].rule, null, 2);

export function RulePlayground() {
  const [asset, setAsset] = useState("bitcoin");
  const [currency, setCurrency] = useState("usd");
  const [ruleText, setRuleText] = useState(INITIAL_RULE);
  const [evaluation, setEvaluation] = useState<PriceEvaluation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setEvaluation(null);

    let rule: unknown;
    try {
      rule = JSON.parse(ruleText) as unknown;
    } catch (caught) {
      setError(
        `Rule is not valid JSON: ${caught instanceof Error ? caught.message : String(caught)}`,
      );
      return;
    }

    setPending(true);
    try {
      setEvaluation(
        await evaluatePrice({
          asset: asset.trim(),
          currency: currency.trim(),
          rule,
        }),
      );
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : `Could not reach the API: ${caught instanceof Error ? caught.message : String(caught)}`,
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Live evaluation</CardTitle>
        <CardDescription>
          <code className="font-mono">POST /api/price/evaluate</code> fetches CoinGecko and runs
          your rule in one edge request.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <form onSubmit={handleSubmit} className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="asset">Asset</Label>
              <Input
                id="asset"
                value={asset}
                onChange={(event) => setAsset(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="bitcoin"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="currency">Quote currency</Label>
              <Input
                id="currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="usd"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Label htmlFor="rule">Rule (JSON Logic)</Label>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRuleText(JSON.stringify(preset.rule, null, 2))}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>
            <Textarea
              id="rule"
              value={ruleText}
              onChange={(event) => setRuleText(event.target.value)}
              rows={9}
              spellCheck={false}
              className="font-mono text-sm leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Play />}
              {pending ? "Evaluating…" : "Evaluate price"}
            </Button>
            <span className="text-xs text-muted-foreground">
              Read-only demo: no monitor is persisted.
            </span>
          </div>
        </form>

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </div>
        ) : null}

        {evaluation ? <ResultPanel evaluation={evaluation} /> : null}
      </CardContent>
    </Card>
  );
}

function ResultPanel({ evaluation }: { evaluation: PriceEvaluation }) {
  const { result, snapshot } = evaluation;

  return (
    <section
      aria-label="Evaluation result"
      className="rounded-xl border bg-muted/30 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Badge className="font-mono text-xs tracking-[0.2em]">
            {result ? "TRUE" : "FALSE"}
          </Badge>
          <p className="text-sm text-muted-foreground">
            Rule matched against {snapshot.asset.toUpperCase()} /{" "}
            {snapshot.currency.toUpperCase()}
          </p>
        </div>
        <Badge variant="outline" className="gap-1.5">
          <Radio />
          edge snapshot
        </Badge>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Metric label="Price" value={formatMoney(snapshot.price, snapshot.currency)} />
        <Metric label="24h change" value={formatPercent(snapshot.change_24h)} />
        <Metric
          label="Market cap"
          value={formatCompactMoney(snapshot.market_cap, snapshot.currency)}
        />
        <Metric label="Snapshot" value={formatTimestamp(snapshot.updated_at)} />
      </dl>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 font-mono text-lg">{value}</dd>
    </div>
  );
}
