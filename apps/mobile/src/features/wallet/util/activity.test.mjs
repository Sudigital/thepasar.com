import { expect, test } from 'bun:test'

import { formatDate, getTransactionStatus, groupTransactionsByDate } from './activity.ts'

function transaction(blockTime, confirmationStatus = 'finalized', err = null) {
  return {
    blockTime,
    confirmationStatus,
    err,
    signature: `sig-${blockTime}`,
    slot: 1n,
  }
}

test('keeps one group per displayed date even when an unknown time interleaves', () => {
  const sameDay = 1700000000n
  const groups = groupTransactionsByDate([
    transaction(sameDay),
    transaction(sameDay + 100n),
    transaction(null),
    transaction(sameDay + 60n),
    transaction(1700100000n),
  ])

  expect(groups.map((group) => group.title)).toEqual([formatDate(sameDay), 'Unknown date', formatDate(1700100000n)])
  expect(groups.map((group) => group.transactions.length)).toEqual([3, 1, 1])
})

test('an error wins over the confirmation status', () => {
  expect(getTransactionStatus(transaction(1n, 'finalized', {})).label).toBe('Failed')
  expect(getTransactionStatus(transaction(1n, 'finalized')).label).toBe('Success')
  expect(getTransactionStatus(transaction(1n, 'confirmed')).label).toBe('Confirmed')
  expect(getTransactionStatus(transaction(1n, 'processed')).label).toBe('Pending')
})
