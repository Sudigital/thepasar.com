export type ActivityTransaction = {
  blockTime: bigint | null
  confirmationStatus?: 'processed' | 'confirmed' | 'finalized' | null
  err: unknown
  memo?: string | null
  signature: string
  slot: bigint
}

export type ActivityGroup = {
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

export function groupTransactionsByDate(transactions: readonly ActivityTransaction[]): ActivityGroup[] {
  const groups = new Map<string, ActivityGroup>()

  for (const transaction of transactions) {
    const title = formatDate(transaction.blockTime)
    const group = groups.get(title)

    if (group) {
      group.transactions.push(transaction)
    } else {
      groups.set(title, { title, transactions: [transaction] })
    }
  }

  return [...groups.values()]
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
