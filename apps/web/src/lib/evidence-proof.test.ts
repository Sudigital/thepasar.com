import { describe, expect, it } from "vitest";

import {
  buildEvidenceProof,
  evidenceProofFilename,
} from "@/lib/evidence-proof";
import type { InsightReceipt, ScanResult } from "@/lib/types";

const RESULT: ScanResult = {
  verdict: "caution",
  reasons: ["Top 10 holder concentration excluding LP is high."],
  passed: ["Mint authority is renounced.", "GT score is 59."],
  evidence: {
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Bonk",
    symbol: "Bonk",
    price_usd: 0.0000019,
    change_24h: 1.2,
    liquidity_usd: 666_573,
    pool_age_days: 30,
    gt_score: 59,
    developer_holding_pct: 0,
    top10_holder_pct: 40.36,
    security_checked: true,
    buys_24h: 100,
    sells_24h: 90,
    observed_at: 1_760_000_000,
  },
  evidence_hash: "a".repeat(64),
  computed_by: "ThePasar",
  data_by: "Coingecko API",
  thresholds: {
    liquidity_avoid_usd: 50_000,
    liquidity_caution_usd: 250_000,
    top10_caution_pct: 40,
    top10_avoid_pct: 60,
    gt_score_avoid: 30,
    gt_score_caution: 50,
    developer_holding_caution_pct: 5,
    developer_holding_avoid_pct: 10,
    pool_age_caution_days: 1,
    sell_pressure_caution_pct: 60,
  },
  margins: [
    {
      metric: "top10",
      label: "Top 10",
      value: 40.36,
      unit: "pct",
      band: "caution",
      improving: {
        threshold: 40,
        next_verdict: "looks_ok",
        distance: 0.36,
        summary:
          "Top 10 needs to fall 0.4 pts to 40.0% or below to clear Caution.",
      },
      worsening: null,
      summary: "Top 10 holder concentration excluding LP is high.",
    },
  ],
};

const RECEIPTS: Record<string, InsightReceipt> = {
  safety: {
    endpoint: "/onchain/networks/solana/tokens/{address}/info",
    fetched_at: 1_760_000_100,
  },
  holders: {
    endpoint:
      "/onchain/networks/solana/tokens/{address}/top_holders?holders=20",
    fetched_at: 1_760_000_100,
  },
};

describe("buildEvidenceProof", () => {
  it("builds a self-contained proof with thresholds, margins, receipts, and attribution", () => {
    const proof = buildEvidenceProof(RESULT, RECEIPTS);

    expect(proof.mint).toBe(RESULT.evidence.address);
    expect(proof.verdict).toBe("caution");
    expect(proof.reasons).toEqual(RESULT.reasons);
    expect(proof.passed).toEqual(RESULT.passed);
    expect(proof.evidence).toEqual(RESULT.evidence);
    expect(proof.evidence_hash).toBe(RESULT.evidence_hash);
    expect(proof.thresholds).toEqual(RESULT.thresholds);
    expect(proof.margins).toEqual(RESULT.margins);
    expect(proof.receipts).toEqual(RECEIPTS);
    expect(proof.attribution).toEqual({
      computed_by: "ThePasar",
      data_by: "Coingecko API",
      statement:
        "Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's.",
    });
    expect(Object.keys(proof).sort()).toEqual([
      "attribution",
      "evidence",
      "evidence_hash",
      "margins",
      "mint",
      "passed",
      "reasons",
      "receipts",
      "thresholds",
      "verdict",
    ]);
  });

  it("defaults missing receipts and tolerates missing margins/thresholds", () => {
    const legacy: ScanResult = {
      ...RESULT,
      thresholds: undefined,
      margins: undefined,
    };
    const proof = buildEvidenceProof(legacy);

    expect(proof.receipts).toEqual({});
    expect(proof.thresholds).toBeNull();
    expect(proof.margins).toEqual([]);
  });

  it("builds a mint-scoped safe filename", () => {
    expect(evidenceProofFilename(RESULT)).toBe(
      `thepasar-evidence-${RESULT.evidence.address}.json`,
    );
    expect(
      evidenceProofFilename({
        ...RESULT,
        evidence: { ...RESULT.evidence, address: "../bad mint" },
      }),
    ).toBe("thepasar-evidence-badmint.json");
    expect(
      evidenceProofFilename({
        ...RESULT,
        evidence: { ...RESULT.evidence, address: "" },
      }),
    ).toBe("thepasar-evidence-token.json");
  });
});
