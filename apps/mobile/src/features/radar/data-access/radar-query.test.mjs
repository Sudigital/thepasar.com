import { expect, test } from 'bun:test'

import { normalizeSearchInput, radarEmpty, searchEnabled } from './radar-query.ts'

test('normalizeSearchInput trims and collapses whitespace', () => {
  expect(normalizeSearchInput('  bonk  ')).toBe('bonk')
  expect(normalizeSearchInput('bonk\t  sol')).toBe('bonk sol')
  expect(normalizeSearchInput('   ')).toBe('')
})

test('searchEnabled needs at least two normalized characters', () => {
  expect(searchEnabled(normalizeSearchInput(' b '))).toBe(false)
  expect(searchEnabled('')).toBe(false)
  expect(searchEnabled('a')).toBe(false)
  expect(searchEnabled('ab')).toBe(true)
  expect(searchEnabled(normalizeSearchInput('  bonk '))).toBe(true)
})

test('radarEmpty is true only for a feed with no tokens and no pools', () => {
  expect(radarEmpty({ tokens: [], pools: [] })).toBe(true)
  expect(radarEmpty({ tokens: [{ address: 'mint' }], pools: [] })).toBe(false)
  expect(radarEmpty({ tokens: [], pools: [{ address: 'pool' }] })).toBe(false)
  expect(radarEmpty(null)).toBe(false)
})
