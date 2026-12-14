export type SafetyVerdict = 'looks_ok' | 'caution' | 'avoid' | 'unknown'

export interface TokenFacts {
  address: string
  name: string | null
  symbol: string | null
  image_url: string | null
  price_usd: number | null
  change_24h: number | null
  liquidity_usd: number | null
  pool_age_days: number | null
  volume_24h: number | null
  gt_score: number | null
  is_honeypot: string | null
  developer_holding_pct?: number | null
  mint_authority: string | null
  freeze_authority: string | null
  security_checked: boolean
  holders: number | null
  top10_holder_pct: number | null
  buys_24h: number | null
  sells_24h: number | null
  observed_at: number
}

export interface SafetyCheck {
  verdict: SafetyVerdict
  reasons: string[]
  passed?: string[]
  evidence: TokenFacts
  evidence_hash: string
  computed_by: string
  data_by: string
}

export function passedChecks(check: SafetyCheck): string[] {
  return check.passed ?? []
}

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '')

export async function scanToken(address: string): Promise<SafetyCheck> {
  if (!API_URL) {
    throw new Error('Set EXPO_PUBLIC_API_URL to the Pasar API base URL.')
  }

  const response = await fetch(`${API_URL}/v1/scan`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ address }),
  })
  const payload = (await response.json().catch(() => null)) as { error?: unknown } | SafetyCheck | null

  if (!response.ok) {
    const message =
      payload && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Scan failed (${response.status})`
    throw new Error(message)
  }

  return payload as SafetyCheck
}

export function memoPayload(check: SafetyCheck): string {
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
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  return `$${Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)}`
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a'
  return `${value.toFixed(2)}%`
}

export function shortAddress(value: string, size = 4): string {
  if (value.length <= size * 2 + 1) return value
  return `${value.slice(0, size)}...${value.slice(-size)}`
}
