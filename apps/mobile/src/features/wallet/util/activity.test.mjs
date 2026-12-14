import { expect, test } from 'bun:test'

import { getTransactionStatus, groupTransactionsByDate } from './activity.ts'

function transaction(blockTime, confirmationStatus = 'finalized', err = null) {
  return {
    blockTime,
    confirmationStatus,
    err,
    signature: `sig-${blockTime}`,
    slot: 1n,
  }
}

test('groups consecutive transactions by UTC date and isolates unknown times', () => {
  const groups = groupTransactionsByDate([
    transaction(1700000000n),
    transaction(1700000100n),
    transaction(null),
    transaction(1700100000n),
  ])

  expect(groups.map((group) => group.dateKey)).toEqual(['2023-11-14', 'unknown', '2023-11-16'])
  expect(groups.map((group) => group.transactions.length)).toEqual([2, 1, 1])
})

test('an error wins over the confirmation status', () => {
  expect(getTransactionStatus(transaction(1n, 'finalized', {})).label).toBe('Failed')
  expect(getTransactionStatus(transaction(1n, 'finalized')).label).toBe('Success')
  expect(getTransactionStatus(transaction(1n, 'confirmed')).label).toBe('Confirmed')
  expect(getTransactionStatus(transaction(1n, 'processed')).label).toBe('Pending')
})
