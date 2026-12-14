import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { JevDecision } from "@/lib/types";

export function JevPreview({ decision }: { decision: JevDecision }) {
  const { answer } = decision;

  return (
    <Alert className="mt-3">
      <AlertTitle className="flex flex-wrap items-center gap-2">
        JEV preview
        <Badge variant="outline">{decision.model}</Badge>
      </AlertTitle>
      <AlertDescription>
        {answer.type === "choice" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                answer.choice === "add"
                  ? "secondary"
                  : answer.choice === "skip"
                    ? "destructive"
                    : "outline"
              }
            >
              {answer.choice} {Math.round(answer.confidence * 100)}%
            </Badge>
            {Object.entries(answer.probabilities)
              .filter(([key]) => key !== answer.choice)
              .map(([key, value]) => (
                <span key={key} className="text-xs text-muted-foreground">
                  {key} {Math.round(value * 100)}%
                </span>
              ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                answer.noul >= 0.6
                  ? "secondary"
                  : answer.noul >= 0.4
                    ? "outline"
                    : "destructive"
              }
            >
              JEV {Math.round(answer.noul * 100)}%
            </Badge>
            <span className="text-xs text-muted-foreground">
              probability the call lands
            </span>
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          JEV is ThePasar&apos;s pre-save review of the call, not a CoinGecko
          field.
        </p>
      </AlertDescription>
    </Alert>
  );
}
