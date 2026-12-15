import type {
  InsightReceipt,
  SafetyMargin,
  SafetyThresholds,
  ScanResult,
  SafetyVerdict,
  TokenEvidence,
} from "@/lib/types";

export const PROOF_ATTRIBUTION =
  "Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's.";

export interface EvidenceProofAttribution {
  computed_by: string;
  data_by: string;
  statement: string;
}

export interface EvidenceProof {
  mint: string;
  verdict: SafetyVerdict;
  reasons: string[];
  passed: string[];
  evidence: TokenEvidence;
  evidence_hash: string;
  thresholds: SafetyThresholds | null;
  margins: SafetyMargin[];
  receipts: Record<string, InsightReceipt>;
  attribution: EvidenceProofAttribution;
}

/**
 * Build a self-contained export of one safety scan. Only evidence fields are
 * copied; user identity, tokens, and arbitrary response keys are never spread.
 */
export function buildEvidenceProof(
  result: ScanResult,
  receipts?: Record<string, InsightReceipt> | null,
): EvidenceProof {
  return {
    mint: result.evidence.address,
    verdict: result.verdict,
    reasons: [...result.reasons],
    passed: [...(result.passed ?? [])],
    evidence: { ...result.evidence },
    evidence_hash: result.evidence_hash,
    thresholds: result.thresholds ?? null,
    margins: result.margins ? [...result.margins] : [],
    receipts: { ...(receipts ?? {}) },
    attribution: {
      computed_by: result.computed_by,
      data_by: result.data_by,
      statement: PROOF_ATTRIBUTION,
    },
  };
}

export function evidenceProofFilename(result: ScanResult): string {
  const mint = result.evidence.address.replace(/[^A-Za-z0-9]/g, "");
  return `thepasar-evidence-${mint || "token"}.json`;
}

export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy selection copy below.
    }
  }
  if (typeof document === "undefined") {
    return false;
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied =
      typeof document.execCommand === "function" &&
      document.execCommand("copy");
    area.remove();
    return copied;
  } catch {
    return false;
  }
}
