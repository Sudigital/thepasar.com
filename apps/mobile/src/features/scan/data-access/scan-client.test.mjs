import { expect, test } from 'bun:test'

import { formatUsd, memoPayload, passedChecks } from './scan-client.ts'

const CHECK = {
  verdict: 'looks_ok',
  reasons: [],
  evidence: { address: 'mint', observed_at: 1 },
  evidence_hash: 'abc123',
  computed_by: 'ThePasar',
  data_by: 'Coingecko API',
}

test('memo payload carries the evidence hash', () => {
  expect(JSON.parse(memoPayload(CHECK))).toEqual({
    v: 1,
    action: 'seal_check',
    address: 'mint',
    verdict: 'looks_ok',
    evidence_hash: 'abc123',
    observed_at: 1,
  })
})

test('formatUsd keeps small token prices readable', () => {
  expect(formatUsd(0.000001885)).toBe('$0.000001885')
})

test('passed checks are optional for older scan payloads', () => {
  expect(passedChecks(CHECK)).toEqual([])
  expect(
    passedChecks({
      ...CHECK,
      passed: ['Mint authority is renounced.', 'GT score is 59.'],
    }),
  ).toEqual(['Mint authority is renounced.', 'GT score is 59.'])
})
