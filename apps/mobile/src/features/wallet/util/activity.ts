export type ActivityTransaction = {
  blockTime: bigint | null
  confirmationStatus?: 'processed' | 'confirmed' | 'finalized' | null
  err: unknown
  memo?: string | null
  signature: string
  slot: bigint
}

export type ActivityGroup = {
  dateKey: string
  title: string
  transactions: ActivityTransaction[]
}

export type ActivityStatus = {
  label: string
  tone: 'danger' | 'muted' | 'success'
}

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
})

export function formatDate(blockTime: ActivityTransaction['blockTime']) {
  if (blockTime === null) {
    return 'Unknown date'
  }

  return dateFormatter.format(new Date(Number(blockTime) * 1000))
}

export function formatTime(blockTime: ActivityTransaction['blockTime']) {
  if (blockTime === null) {
    return 'Time unavailable'
  }

  return timeFormatter.format(new Date(Number(blockTime) * 1000))
}

export function getDateKey(blockTime: ActivityTransaction['blockTime']) {
  if (blockTime === null) {
    return 'unknown'
  }

  return new Date(Number(blockTime) * 1000).toISOString().slice(0, 10)
}

export function groupTransactionsByDate(transactions: readonly ActivityTransaction[]): ActivityGroup[] {
  return transactions.reduce<ActivityGroup[]>((groups, transaction) => {
    const dateKey = getDateKey(transaction.blockTime)
    const lastGroup = groups[groups.length - 1]

    if (lastGroup?.dateKey === dateKey) {
      lastGroup.transactions.push(transaction)
      return groups
    }

    groups.push({
      dateKey,
      title: formatDate(transaction.blockTime),
      transactions: [transaction],
    })
    return groups
  }, [])
}

export function getTransactionStatus(transaction: ActivityTransaction): ActivityStatus {
  if (transaction.err) {
    return { label: 'Failed', tone: 'danger' }
  }

  if (transaction.confirmationStatus === 'finalized') {
    return { label: 'Success', tone: 'success' }
  }

  return {
    label: transaction.confirmationStatus === 'confirmed' ? 'Confirmed' : 'Pending',
    tone: 'muted',
  }
}
