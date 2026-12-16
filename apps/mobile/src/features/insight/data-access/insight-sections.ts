import type { TokenInsight } from '@/lib/api-types'

export const INSIGHT_TABS = ['overview', 'safety', 'market', 'pools', 'activity'] as const

export type InsightTab = (typeof INSIGHT_TABS)[number]

export const TAB_LABELS: Record<InsightTab, string> = {
  overview: 'Overview',
  safety: 'Safety',
  market: 'Market',
  pools: 'Pools',
  activity: 'Activity',
}

export function when(seconds: number | null | undefined): string {
  if (!seconds) return 'n/a'
  return new Date(seconds * 1000).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function friendlySectionError(message: string): string {
  const upstream = /CoinGecko returned HTTP (\d+)(.*)/i.exec(message)
  if (!upstream) return message

  const status = upstream[1]
  const detail = upstream[2] ?? ''
  if (status === '404' || /not found/i.test(detail)) return 'CoinGecko has no data for this section for this token.'
  if (status === '429') return 'CoinGecko rate limit reached. Try again shortly.'
  return `CoinGecko data is temporarily unavailable (HTTP ${status}).`
}

function tabAvailable(insight: TokenInsight, tab: InsightTab): boolean {
  switch (tab) {
    case 'overview':
      return true
    case 'safety':
      return Boolean(insight.safety) || 'safety' in insight.errors
    case 'market':
      return Boolean(insight.market ?? insight.market_context) || 'market' in insight.errors
    case 'pools':
      return insight.pools.length > 0 || 'pools' in insight.errors
    case 'activity':
      return (
        insight.traders.length > 0 ||
        insight.trades.length > 0 ||
        'traders' in insight.errors ||
        'trades' in insight.errors
      )
  }
}

export function tabsFor(insight: TokenInsight): InsightTab[] {
  return INSIGHT_TABS.filter((tab) => tabAvailable(insight, tab))
}

export function insightTitle(insight: TokenInsight): string {
  return insight.token?.name ?? insight.token?.symbol ?? insight.address
}

export function poolWindowLabels(pool: TokenInsight['pools'][number]): string[] {
  return ['m5', 'm15', 'm30', 'h1', 'h6', 'h24'].filter((key) => pool.windows[key] !== undefined)
}
