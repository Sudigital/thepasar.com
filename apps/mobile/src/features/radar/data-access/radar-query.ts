import type { ExplorerFeed } from '@/lib/api-types'

export const RADAR_MIN_SEARCH_LENGTH = 2

/** Trims the raw input and collapses runs of whitespace into single spaces. */
export function normalizeSearchInput(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/** A search runs only once the normalized query reaches the minimum length. */
export function searchEnabled(normalized: string): boolean {
  return normalized.length >= RADAR_MIN_SEARCH_LENGTH
}

/** True when a feed arrived but carries neither tokens nor pools. */
export function radarEmpty(feed: Pick<ExplorerFeed, 'tokens' | 'pools'> | null | undefined): boolean {
  if (!feed) return false
  return feed.tokens.length === 0 && feed.pools.length === 0
}
