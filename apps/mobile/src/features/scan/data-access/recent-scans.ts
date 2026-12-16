import type { ScanResult, SafetyVerdict } from '@/lib/api-types'

export interface RecentScan {
  address: string
  name: string | null
  symbol: string | null
  verdict: SafetyVerdict
  evidence_hash: string
  observed_at: number
  scanned_at: number
}

export const MAX_RECENT_SCANS = 5

export function toRecentScan(result: ScanResult, scannedAt = Math.floor(Date.now() / 1000)): RecentScan {
  return {
    address: result.evidence.address,
    name: result.evidence.name ?? null,
    symbol: result.evidence.symbol ?? null,
    verdict: result.verdict,
    evidence_hash: result.evidence_hash,
    observed_at: result.evidence.observed_at,
    scanned_at: scannedAt,
  }
}

/** Newest first, one row per mint, capped at `MAX_RECENT_SCANS`. */
export function pushRecent(list: RecentScan[], entry: RecentScan): RecentScan[] {
  return [entry, ...list.filter((item) => item.address !== entry.address)].slice(0, MAX_RECENT_SCANS)
}
