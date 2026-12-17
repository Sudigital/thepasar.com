import { expect, test } from 'bun:test'

import { INSIGHT_TABS, friendlySectionError, tabsFor, when } from './insight-sections.ts'

const EMPTY = {
  address: 'mint',
  timeframe: '1h',
  window: '1h',
  token: null,
  market: null,
  safety: null,
  holders: null,
  pools: [],
  traders: [],
  trades: [],
  rwa: null,
  news: [],
  market_context: null,
  errors: {},
  receipts: {},
  fetched_at: 1,
}

test('all five tabs show even when sections are empty', () => {
  expect(tabsFor(EMPTY)).toEqual(['overview', 'safety', 'market', 'pools', 'activity'])
})

test('a section error still shows every tab', () => {
  expect(tabsFor({ ...EMPTY, errors: { market: 'CoinGecko returned HTTP 429' } })).toEqual([...INSIGHT_TABS])
})

test('populated sections appear in web order', () => {
  const insight = {
    ...EMPTY,
    market: { price_usd: 1 },
    safety: { verdict: 'caution' },
    pools: [{ address: 'pool' }],
    trades: [{ timestamp: 1 }],
  }

  expect(tabsFor(insight)).toEqual(['overview', 'safety', 'market', 'pools', 'activity'])
})

test('upstream errors become human copy and keep unknown text', () => {
  expect(friendlySectionError('CoinGecko returned HTTP 404 not found')).toBe(
    'CoinGecko has no data for this section for this token.',
  )
  expect(friendlySectionError('CoinGecko returned HTTP 429')).toBe('CoinGecko rate limit reached. Try again shortly.')
  expect(friendlySectionError('CoinGecko returned HTTP 503')).toBe(
    'CoinGecko data is temporarily unavailable (HTTP 503).',
  )
  expect(friendlySectionError('Pools failed')).toBe('Pools failed')
})

test('timestamps render and an absent one stays n/a', () => {
  expect(when(null)).toBe('n/a')
  expect(when(1_700_000_000)).not.toBe('n/a')
})
