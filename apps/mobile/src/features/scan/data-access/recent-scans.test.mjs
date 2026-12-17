import { expect, test } from 'bun:test'

import { mintFromQr } from './qr-payload.ts'
import { pushRecent, toRecentScan, MAX_RECENT_SCANS } from './recent-scans.ts'

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

test('a raw mint is accepted', () => {
  expect(mintFromQr(BONK)).toBe(BONK)
  expect(mintFromQr(`  ${BONK}\n`)).toBe(BONK)
})

test('a solana pay transfer request yields the token, not the recipient', () => {
  expect(mintFromQr(`solana:${USDC}?spl-token=${BONK}`)).toBe(BONK)
  expect(mintFromQr(`solana:${USDC}`)).toBe(USDC)
})

test('junk is rejected', () => {
  expect(mintFromQr('')).toBeNull()
  expect(mintFromQr('hello world')).toBeNull()
  expect(mintFromQr('solana:')).toBeNull()
  expect(mintFromQr('https://thepasar.com/token/abc')).toBeNull()
})

function entry(address, scannedAt) {
  return {
    address,
    name: null,
    symbol: null,
    verdict: 'caution',
    evidence_hash: `hash-${address}`,
    observed_at: scannedAt,
    scanned_at: scannedAt,
  }
}

test('recent scans are newest first, deduped by mint, and capped', () => {
  let list = []
  for (let index = 0; index < MAX_RECENT_SCANS + 2; index += 1) {
    list = pushRecent(list, entry(`mint-${index}`, index))
  }

  expect(list).toHaveLength(MAX_RECENT_SCANS)
  expect(list[0]?.address).toBe(`mint-${MAX_RECENT_SCANS + 1}`)

  list = pushRecent(list, entry('mint-3', 99))
  expect(list[0]?.address).toBe('mint-3')
  expect(list.filter((item) => item.address === 'mint-3')).toHaveLength(1)
})

test('a scan becomes a recent entry without user identity', () => {
  const recent = toRecentScan(
    {
      verdict: 'avoid',
      reasons: ['Top 10 holds 70%'],
      passed: [],
      evidence: { address: BONK, symbol: 'BONK', name: 'Bonk', security_checked: true, observed_at: 42 },
      evidence_hash: 'abc',
      computed_by: 'ThePasar',
      data_by: 'Coingecko API',
    },
    100,
  )

  expect(recent).toEqual({
    address: BONK,
    name: 'Bonk',
    symbol: 'BONK',
    verdict: 'avoid',
    evidence_hash: 'abc',
    observed_at: 42,
    scanned_at: 100,
  })
})
