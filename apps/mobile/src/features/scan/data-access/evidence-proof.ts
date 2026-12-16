import type {
  InsightReceipt,
  SafetyMargin,
  SafetyThresholds,
  SafetyVerdict,
  ScanResult,
  TokenEvidence,
} from '@/lib/api-types'

import { DATA_ATTRIBUTION } from './scan-client'

export interface EvidenceProof {
  mint: string
  verdict: SafetyVerdict
  reasons: string[]
  passed: string[]
  evidence: TokenEvidence
  evidence_hash: string
  thresholds: SafetyThresholds | null
  margins: SafetyMargin[]
  receipts: Record<string, InsightReceipt>
  attribution: {
    computed_by: string
    data_by: string
    statement: string
  }
}

/**
 * Self-contained export of one safety scan. Only evidence fields are copied;
 * no user identity, token, or arbitrary response key is spread.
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
      statement: DATA_ATTRIBUTION,
    },
  }
}
