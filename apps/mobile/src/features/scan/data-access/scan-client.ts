import type { SafetyMargin, ScanResult } from '@/lib/api-types'

export const DATA_ATTRIBUTION = "Data by Coingecko API. Verdicts and scores are ThePasar's, not Coingecko's."

export function passedChecks(result: { passed?: string[] }): string[] {
  return result.passed ?? []
}

export function memoPayload(
  check: Pick<ScanResult, 'verdict' | 'evidence_hash'> & { evidence: { address: string; observed_at: number } },
): string {
  return JSON.stringify({
    v: 1,
    action: 'seal_check',
    address: check.evidence.address,
    verdict: check.verdict,
    evidence_hash: check.evidence_hash,
    observed_at: check.evidence.observed_at,
  })
}

export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  if (value === 0) return '$0'
  if (Math.abs(value) < 0.01) return `$${value.toPrecision(4)}`
  if (Math.abs(value) < 1) return `$${value.toFixed(4)}`
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value)
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

export function shortAddress(value: string, size = 4): string {
  if (value.length <= size * 2 + 1) return value
  return `${value.slice(0, size)}…${value.slice(-size)}`
}

export function formatMarginValue(margin: SafetyMargin): string {
  if (margin.unit === 'status') {
    if (margin.band === 'avoid') return 'Live'
    if (margin.band === 'ok') return 'Renounced'
    return 'n/a'
  }
  if (margin.value === null || margin.value === undefined || !Number.isFinite(margin.value)) return 'n/a'

  switch (margin.unit) {
    case 'usd':
      return formatCompactUsd(margin.value)
    case 'pct':
      return `${margin.value.toFixed(1)}%`
    case 'days':
      return `${margin.value.toFixed(1)} d`
    default:
      return margin.value.toFixed(2)
  }
}

const THRESHOLD_LABELS: {
  key: keyof NonNullable<ScanResult['thresholds']>
  label: string
  format(value: number): string
}[] = [
  { key: 'liquidity_avoid_usd', label: 'Liquidity avoid', format: (value) => formatCompactUsd(value) },
  { key: 'liquidity_caution_usd', label: 'Liquidity caution', format: (value) => formatCompactUsd(value) },
  { key: 'top10_caution_pct', label: 'Top 10 caution', format: (value) => `${value}%` },
  { key: 'top10_avoid_pct', label: 'Top 10 avoid', format: (value) => `${value}%` },
  { key: 'gt_score_avoid', label: 'GT score avoid', format: (value) => value.toFixed(0) },
  { key: 'gt_score_caution', label: 'GT score caution', format: (value) => value.toFixed(0) },
  { key: 'developer_holding_caution_pct', label: 'Dev holding caution', format: (value) => `${value}%` },
  { key: 'developer_holding_avoid_pct', label: 'Dev holding avoid', format: (value) => `${value}%` },
  { key: 'pool_age_caution_days', label: 'Pool age caution', format: (value) => `${value} d` },
  { key: 'sell_pressure_caution_pct', label: 'Sell pressure caution', format: (value) => `${value}%` },
]

export function thresholdRows(thresholds: ScanResult['thresholds']): { label: string; value: string }[] {
  if (!thresholds) return []
  return THRESHOLD_LABELS.map(({ key, label, format }) => ({ label, value: format(thresholds[key]) }))
}
