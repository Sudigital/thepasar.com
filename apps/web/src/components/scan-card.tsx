import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  buildEvidenceProof,
  copyText,
  evidenceProofFilename,
} from "@/lib/evidence-proof";
import {
  formatCompactUsd,
  formatPct,
  formatUsd,
  shortAddress,
} from "@/lib/format";
import type { InsightReceipt, ScanResult, SafetyVerdict } from "@/lib/types";
import { cn } from "@/lib/utils";

const VERDICT_STYLE: Record<
  SafetyVerdict,
  { label: string; panel: string; accent: string }
> = {
  looks_ok: {
    label: "Looks OK",
    panel: "border-verdict-ok/35 bg-verdict-ok/8",
    accent: "text-verdict-ok",
  },
  caution: {
    label: "Caution",
    panel: "border-verdict-caution/35 bg-verdict-caution/8",
    accent: "text-verdict-caution",
  },
  avoid: {
    label: "Avoid",
    panel: "border-verdict-avoid/35 bg-verdict-avoid/8",
    accent: "text-verdict-avoid",
  },
  unknown: {
    label: "Unknown",
    panel: "border-verdict-unknown/35 bg-verdict-unknown/8",
    accent: "text-verdict-unknown",
  },
};

export function ScanCard({
  result,
  onWatch,
  receipts,
}: {
  result: ScanResult;
  onWatch?: () => void;
  receipts?: Record<string, InsightReceipt>;
}) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const style = VERDICT_STYLE[result.verdict];

  async function handleCopyProof() {
    const proof = buildEvidenceProof(result, receipts);
    const copied = await copyText(JSON.stringify(proof, null, 2));
    setCopyStatus(copied ? "copied" : "failed");
  }

  function handleDownloadProof() {
    const proof = buildEvidenceProof(result, receipts);
    const blob = new Blob([JSON.stringify(proof, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = evidenceProofFilename(result);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }
  const evidence = result.evidence;
  const title = evidence.name ?? evidence.symbol ?? "This token";
  const top10 =
    evidence.top10_holder_pct === null ||
    evidence.top10_holder_pct === undefined
      ? "n/a"
      : `${evidence.top10_holder_pct.toFixed(1)}%`;

  return (
    <Card aria-label={`Scan result for ${title}`} className={cn("border", style.panel)}>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-center gap-3">
            <Avatar className="size-11">
              {evidence.image_url ? (
                <AvatarImage src={evidence.image_url} alt="" />
              ) : null}
              <AvatarFallback>{title.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-lg">{title}</CardTitle>
              <CardDescription className="font-mono text-xs">
                {shortAddress(evidence.address, 5)}
              </CardDescription>
            </div>
          </div>
          <div className="text-right">
            <Badge
              variant="outline"
              className={cn("text-sm", style.accent)}
            >
              {style.label}
            </Badge>
            <CardDescription className="mt-1 text-xs">
              Verdict by ThePasar
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {result.reasons.length > 0 ? (
          <Alert>
            <AlertTitle>Reasons</AlertTitle>
            <AlertDescription>
              <ul className="flex flex-col gap-2">
                {result.reasons.map((reason) => (
                  <li key={reason} className="flex gap-2 text-sm">
                    <span
                      className={cn(
                        "mt-1.5 size-1.5 shrink-0 rounded-full bg-current",
                        style.accent,
                      )}
                    />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : (
          <Alert>
            <AlertTitle>No flags</AlertTitle>
            <AlertDescription>
              No flags in the available facts.
            </AlertDescription>
          </Alert>
        )}

        {result.passed && result.passed.length > 0 ? (
          <Alert>
            <AlertTitle>Passed checks</AlertTitle>
            <AlertDescription>
              <ul className="flex flex-col gap-2">
                {result.passed.map((item) => (
                  <li key={item} className="flex gap-2 text-sm">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-verdict-ok" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Price</TableHead>
              <TableHead>24h</TableHead>
              <TableHead>Liquidity</TableHead>
              <TableHead>Top 10</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-mono text-sm tabular-nums">
                {formatUsd(evidence.price_usd)}
              </TableCell>
              <TableCell className="font-mono text-sm tabular-nums">
                {formatPct(evidence.change_24h)}
              </TableCell>
              <TableCell className="font-mono text-sm tabular-nums">
                {formatCompactUsd(evidence.liquidity_usd)}
              </TableCell>
              <TableCell className="font-mono text-sm tabular-nums">
                {top10}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <Separator />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Evidence hash</span>
            <Badge variant="outline" className="w-fit font-mono text-xs">
              {result.evidence_hash.slice(0, 16)}…
            </Badge>
          </div>
          {onWatch ? (
            <Button type="button" variant="outline" onClick={onWatch}>
              Watch this token
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCopyProof()}
          >
            Copy evidence proof
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadProof}
          >
            Download JSON
          </Button>
          {copyStatus !== "idle" ? (
            <span
              role="status"
              className={cn(
                "text-xs",
                copyStatus === "copied"
                  ? "text-verdict-ok"
                  : "text-verdict-avoid",
              )}
            >
              {copyStatus === "copied"
                ? "Evidence proof copied"
                : "Copy failed — download the JSON instead."}
            </span>
          ) : null}
        </div>
      </CardContent>

      <CardFooter className="text-xs text-muted-foreground">
        Data by Coingecko API. Verdicts and scores are ThePasar's, not
        Coingecko's.
      </CardFooter>
    </Card>
  );
}
