import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const FEATURES = [
  {
    title: "A check before you buy",
    body: "Liquidity, holder concentration, mint and freeze authority, and the honeypot flag, read from Coingecko and turned into a plain verdict.",
  },
  {
    title: "A rule that keeps watching",
    body: "Set a price, change, liquidity, or holder threshold on any Solana mint. The monitor runs on the edge while your browser is closed.",
  },
  {
    title: "A signal where you are",
    body: "Link the Telegram bot once. When the rule fires, the evidence and a short rationale land in the chat.",
  },
];

export function SignIn({ onLogin }: { onLogin: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6">
      <header className="flex items-center justify-between py-5">
        <span className="text-base font-semibold tracking-tight">Pasar Watch</span>
        <span className="text-xs text-muted-foreground">A ThePasar product</span>
      </header>
      <Separator />

      <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="text-sm text-primary">Solana long-tail markets</p>
          <h1 className="mt-4 max-w-xl text-5xl font-semibold tracking-tight text-balance sm:text-6xl">
            Know what you're buying.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-pretty text-muted-foreground">
            Paste a Solana mint. Read the facts in plain language. Then let a watch
            rule tell you when it moves.
          </p>
          <Button size="lg" className="mt-8" onClick={onLogin}>
            Sign in to watch
          </Button>
          <p className="mt-3 max-w-md text-xs text-muted-foreground">
            Email or wallet through Privy. The Coingecko key stays on the server.
          </p>
        </div>

        <div className="border-border/70 lg:border-l lg:pl-10">
          <p className="text-sm text-muted-foreground">What you get</p>
          <div className="mt-4 grid gap-4">
            {FEATURES.map((feature) => (
              <Card key={feature.title}>
                <CardHeader>
                  <CardTitle className="text-sm">{feature.title}</CardTitle>
                  <CardDescription>{feature.body}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <Separator />
      <footer className="py-6 text-xs text-muted-foreground">
        Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's.
      </footer>
    </main>
  );
}
