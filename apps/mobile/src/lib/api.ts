import type { ExplorerFeed, ScanResult, TokenInsight } from './api-types'

export interface MeResponse {
  user: { sub: string; email: string | null }
}

export const API_BASE = (process.env.EXPO_PUBLIC_API_URL ?? 'https://api.thepasar.com').replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Resolves the Privy access token per request; public routes use `publicToken`. */
export type AccessToken = () => Promise<string | null>

export const publicToken: AccessToken = async () => null

async function request<T>(path: string, getToken: AccessToken, init?: RequestInit): Promise<T> {
  const token = await getToken().catch(() => null)
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })

  const payload: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed with status ${response.status}`
    throw new ApiError(message, response.status)
  }

  return payload as T
}

export type InsightTimeframe = '1m' | '5m' | '15m' | '1h' | '1d'

export interface Api {
  scan(address: string): Promise<ScanResult>
  demoInsights(address: string, timeframe?: InsightTimeframe): Promise<TokenInsight>
  me(): Promise<MeResponse>
  insights(address: string, timeframe?: InsightTimeframe, refresh?: boolean): Promise<TokenInsight>
  explorerTrending(refresh?: boolean): Promise<ExplorerFeed>
  explorerSearch(query: string): Promise<ExplorerFeed>
}

export function createApi(getToken: AccessToken): Api {
  return {
    scan: (address: string) =>
      request<ScanResult>('/v1/scan', publicToken, {
        method: 'POST',
        body: JSON.stringify({ address }),
      }),

    demoInsights: (address: string, timeframe: InsightTimeframe = '1h') =>
      request<TokenInsight>(
        `/v1/demo/insights/${encodeURIComponent(address)}?timeframe=${encodeURIComponent(timeframe)}`,
        publicToken,
      ),

    me: () => request<MeResponse>('/v1/me', getToken),

    insights: (address: string, timeframe: InsightTimeframe = '1h', refresh = false) =>
      request<TokenInsight>(
        `/v1/tokens/${encodeURIComponent(address)}/insights?timeframe=${encodeURIComponent(timeframe)}${
          refresh ? '&refresh=1' : ''
        }`,
        getToken,
      ),

    explorerTrending: (refresh = false) =>
      request<ExplorerFeed>(`/v1/explorer/trending${refresh ? '?refresh=1' : ''}`, getToken),

    explorerSearch: (query: string) =>
      request<ExplorerFeed>(`/v1/explorer/search?q=${encodeURIComponent(query)}`, getToken),
  }
}

export const publicApi = createApi(publicToken)
