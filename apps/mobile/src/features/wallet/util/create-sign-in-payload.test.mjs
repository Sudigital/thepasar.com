import { expect, test } from 'bun:test'

import { APP_DOMAIN, APP_URI, EXPIRES_AT_SECONDS, createSignInPayload } from './create-sign-in-payload.tsx'

test('the SIWS payload uses the public dapp domain, not the dev scheme', () => {
  const issuedAt = new Date('2026-12-14T03:41:32.927Z')
  const payload = createSignInPayload({
    account: { address: { toString: () => '2VNKqH3aL3xQkZGZ7wj3F6GWZ5E6VSovs3svLesaxwCo' } },
    cluster: 'solana:devnet',
    session: { issuedAt, nonce: 'nonce', requestId: 'request' },
    statement: 'We hope you enjoy your stay!',
  })

  expect(APP_DOMAIN).toBe('thepasar.com')
  expect(APP_URI).toBe('https://thepasar.com')
  expect(payload.domain).toBe('thepasar.com')
  expect(payload.uri).toBe('https://thepasar.com')
  expect(payload.resources).toEqual([
    'https://thepasar.com/activity',
    'https://thepasar.com/scan',
    'https://thepasar.com/settings',
  ])
  expect(EXPIRES_AT_SECONDS).toBe(300)
  expect(payload.expirationTime).toBe(new Date(issuedAt.getTime() + 300_000).toISOString())
})
