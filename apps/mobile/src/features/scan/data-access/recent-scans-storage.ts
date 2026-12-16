import { createMMKV } from 'react-native-mmkv'

import { pushRecent, type RecentScan } from '@/features/scan/data-access/recent-scans'

const STORAGE_KEY = 'thepasar:recent-scans'
const storage = createMMKV({ id: 'thepasar-scan' })

export function readRecentScans(): RecentScan[] {
  const raw = storage.getString(STORAGE_KEY)
  if (!raw) return []

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isRecentScan)
  } catch {
    return []
  }
}

export function addRecentScan(entry: RecentScan): RecentScan[] {
  const next = pushRecent(readRecentScans(), entry)
  storage.set(STORAGE_KEY, JSON.stringify(next))
  return next
}

function isRecentScan(value: unknown): value is RecentScan {
  return (
    typeof value === 'object' &&
    value !== null &&
    'address' in value &&
    typeof value.address === 'string' &&
    'verdict' in value &&
    typeof value.verdict === 'string'
  )
}
