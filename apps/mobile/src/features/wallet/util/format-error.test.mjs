import { expect, test } from 'bun:test'

import { formatError } from './format-error.tsx'

const CANCELED = 'The wallet canceled the request. Try again.'

test('maps cancellation errors to the cancellation copy', () => {
  expect(formatError(new Error('CancellationException: request abandoned'))).toBe(CANCELED)
  expect(formatError({ code: 'ERROR_ASSOCIATION_CANCELLED', message: 'Association failed' })).toBe(CANCELED)
  expect(formatError({ code: 'Session not established: Local association cancelled by user' })).toBe(CANCELED)
  expect(formatError('Local association cancelled by user')).toBe(CANCELED)
})

test('keeps ordinary messages and names an unknown error', () => {
  expect(formatError(new Error('RPC unavailable'))).toBe('RPC unavailable')
  expect(formatError('plain string')).toBe('plain string')
  expect(formatError({ code: 'constructor', message: 'boom' })).toBe('boom')
  expect(formatError({})).toBe('Unknown error occurred')
})
