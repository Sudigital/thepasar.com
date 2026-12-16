import { afterEach, expect, test } from 'bun:test'

import { API_BASE, ApiError, createApi } from './api.ts'

const realFetch = globalThis.fetch
const calls = []

function stubFetch(payload, init) {
  calls.length = 0
  globalThis.fetch = async (input, requestInit) => {
    calls.push({ url: String(input), init: requestInit })
    return new Response(JSON.stringify(payload), { status: init?.status ?? 200 })
  }
}

afterEach(() => {
  globalThis.fetch = realFetch
})

test('sends the access token as a bearer header', async () => {
  stubFetch({ user: { sub: 'did:privy:1', email: null } })
  const api = createApi(async () => 'token-1')

  await api.me()

  expect(calls[0]?.url).toBe(`${API_BASE}/v1/me`)
  expect(calls[0]?.init?.headers.authorization).toBe('Bearer token-1')
})

test('omits the bearer header when the session is absent', async () => {
  stubFetch({ series: [], errors: [] })
  const api = createApi(async () => null)

  await api.explorerTrending()

  expect(calls[0]?.init?.headers.authorization).toBeUndefined()
})

test('maps the server error envelope to ApiError', async () => {
  stubFetch({ error: 'invalid token' }, { status: 401 })
  const api = createApi(async () => 'expired')

  await expect(api.me()).rejects.toMatchObject({ name: 'ApiError', message: 'invalid token', status: 401 })
  await expect(api.me()).rejects.toBeInstanceOf(ApiError)
})

test('builds encoded insight and search paths', async () => {
  stubFetch({})
  const api = createApi(async () => 'token-1')

  await api.insights('mint/with space', '5m')
  await api.insights('mint', '1h', true)
  await api.explorerSearch('bonk & wif')

  expect(calls[0]?.url).toBe(`${API_BASE}/v1/tokens/mint%2Fwith%20space/insights?timeframe=5m`)
  expect(calls[1]?.url).toBe(`${API_BASE}/v1/tokens/mint/insights?timeframe=1h&refresh=1`)
  expect(calls[2]?.url).toBe(`${API_BASE}/v1/explorer/search?q=bonk%20%26%20wif`)
})

test('scan posts the mint without a token', async () => {
  stubFetch({})
  const api = createApi(async () => 'token-1')

  await api.scan('mint')

  expect(calls[0]?.url).toBe(`${API_BASE}/v1/scan`)
  expect(calls[0]?.init?.method).toBe('POST')
  expect(calls[0]?.init?.body).toBe(JSON.stringify({ address: 'mint' }))
  expect(calls[0]?.init?.headers.authorization).toBeUndefined()
})

test('falls back to a status message when the body is not JSON', async () => {
  calls.length = 0
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), init })
    return new Response('not json', { status: 502 })
  }

  await expect(createApi(async () => null).me()).rejects.toMatchObject({
    message: 'Request failed with status 502',
    status: 502,
  })
})
