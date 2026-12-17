import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { RefreshControl, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Avatar, Button, Card, Input, Text, XStack, YStack } from 'tamagui'

import { normalizeSearchInput, radarEmpty, searchEnabled } from '@/features/radar/data-access/radar-query'
import {
  DATA_ATTRIBUTION,
  formatCompactUsd,
  formatPct,
  formatUsd,
  shortAddress,
} from '@/features/scan/data-access/scan-client'
import type { ExplorerPool, ExplorerToken } from '@/lib/api-types'
import { useApi } from '@/lib/use-api'

const MONO = { fontFamily: 'monospace' } as const

type RadarTab = 'tokens' | 'pools'

function changeTone(value: number | null | undefined): 'green-100' | 'red-300' | undefined {
  if (value === null || value === undefined) return undefined
  return value >= 0 ? 'green-100' : 'red-300'
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <YStack flex={1} gap={2}>
      <Text color="color-10" fontSize={10}>
        {label}
      </Text>
      <Text fontSize={11} numberOfLines={1} style={MONO}>
        {value}
      </Text>
    </YStack>
  )
}

function TokenRow({ token, onPress }: { token: ExplorerToken; onPress(): void }) {
  const label = token.symbol ?? shortAddress(token.address, 4)
  const title = token.name ?? label

  return (
    <Card accessibilityLabel={`Open ${title}`} accessibilityRole="button" gap={12} onPress={onPress} p={14}>
      <XStack items="center" gap={12}>
        <Avatar rounded={10} size={40}>
          {token.image ? <Avatar.Image accessibilityIgnoresInvertColors src={token.image} /> : null}
          <Avatar.Fallback backgroundColor="color-5" items="center" justify="center">
            <Text fontSize={12} fontWeight="700">
              {title.slice(0, 2).toUpperCase()}
            </Text>
          </Avatar.Fallback>
        </Avatar>
        <YStack flex={1} gap={2}>
          <Text fontWeight="600" numberOfLines={1}>
            {title}
          </Text>
          <Text color="color-10" fontSize={11} numberOfLines={1} style={MONO}>
            {`$${label} · ${shortAddress(token.address, 5)}`}
          </Text>
        </YStack>
        <YStack items="flex-end" gap={2}>
          <Text fontSize={12} style={MONO}>
            {formatUsd(token.price_usd)}
          </Text>
          <Text color={changeTone(token.change_24h)} fontSize={11} style={MONO}>
            {formatPct(token.change_24h)}
          </Text>
        </YStack>
      </XStack>
      <XStack gap={12}>
        <Stat label="Liquidity" value={formatCompactUsd(token.liquidity_usd)} />
        <Stat label="24h volume" value={formatCompactUsd(token.volume_24h)} />
        <Stat
          label="Buys / sells"
          value={`${token.buys_24h?.toLocaleString() ?? '–'} / ${token.sells_24h?.toLocaleString() ?? '–'}`}
        />
      </XStack>
    </Card>
  )
}

function PoolRow({ pool, onPress }: { pool: ExplorerPool; onPress?: () => void }) {
  const label = pool.name ?? shortAddress(pool.address, 5)

  return (
    <Card
      accessibilityLabel={`Open ${label}`}
      accessibilityRole={onPress ? 'button' : undefined}
      gap={10}
      onPress={onPress}
      p={14}
    >
      <XStack items="center" gap={10} justify="space-between">
        <YStack flex={1} gap={2}>
          <Text fontWeight="600" numberOfLines={1}>
            {label}
          </Text>
          <Text color="color-10" fontSize={11} numberOfLines={1}>
            {`${pool.base_symbol ?? '?'} / ${pool.quote_symbol ?? '?'}`}
          </Text>
        </YStack>
        <XStack backgroundColor="color-5" px={8} py={2} rounded={999}>
          <Text fontSize={10}>{pool.dex ?? 'n/a'}</Text>
        </XStack>
      </XStack>
      <XStack gap={12}>
        <Stat label="Liquidity" value={formatCompactUsd(pool.reserve_usd)} />
        <Stat label="24h volume" value={formatCompactUsd(pool.volume_24h)} />
        <Stat label="24h change" value={formatPct(pool.change_24h)} />
        <Stat
          label="Buys / sells"
          value={`${pool.buys_24h?.toLocaleString() ?? '–'} / ${pool.sells_24h?.toLocaleString() ?? '–'}`}
        />
      </XStack>
    </Card>
  )
}

export function RadarFeatureEntry() {
  const api = useApi()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [input, setInput] = useState('')
  const [normalized, setNormalized] = useState('')
  const [tab, setTab] = useState<RadarTab>('tokens')

  useEffect(() => {
    const timer = setTimeout(() => setNormalized(normalizeSearchInput(input)), 350)
    return () => clearTimeout(timer)
  }, [input])

  const searching = searchEnabled(normalized)

  const trending = useQuery({
    queryKey: ['radar', 'trending'],
    queryFn: () => api.explorerTrending(),
    staleTime: 60_000,
  })

  const search = useQuery({
    queryKey: ['radar', 'search', normalized],
    queryFn: () => api.explorerSearch(normalized),
    enabled: searching,
    staleTime: 30_000,
  })

  const active = searching ? search : trending
  const feed = active.data ?? null
  const error = active.error ? active.error.message || 'Request failed.' : null
  const empty = !active.isPending && radarEmpty(feed)

  function openToken(address: string) {
    router.push({ pathname: '/token/[address]', params: { address } })
  }

  return (
    <ScrollView
      contentContainerStyle={{ gap: 16, paddingBottom: 32, paddingTop: insets.top + 16 }}
      refreshControl={<RefreshControl refreshing={active.isFetching} onRefresh={() => void active.refetch()} />}
      style={{ flex: 1 }}
    >
      <YStack gap={16} px={16}>
        <XStack items="center" gap={12} justify="space-between">
          <YStack flex={1} gap={2}>
            <Text fontSize={22} fontWeight="700">
              Radar
            </Text>
            <Text color="color-10" fontSize={11}>
              Solana long-tail markets, one tap from the evidence dossier
            </Text>
          </YStack>
          <Button
            accessibilityLabel="Refresh radar"
            disabled={active.isFetching}
            onPress={() => void active.refetch()}
            size="sm"
            variant="outlined"
          >
            {active.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </XStack>

        <XStack gap={8}>
          <Input
            accessibilityLabel="Search Solana tokens"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect={false}
            flex={1}
            onChangeText={setInput}
            placeholder="Name, symbol, or mint address"
            spellCheck={false}
            value={input}
          />
          <Button
            accessibilityLabel="Clear search input"
            disabled={input.length === 0}
            onPress={() => setInput('')}
            size="sm"
            variant="outlined"
          >
            Clear
          </Button>
        </XStack>

        <XStack backgroundColor="color-3" gap={4} p={3} rounded={10}>
          <Button
            accessibilityState={{ selected: tab === 'tokens' }}
            flex={1}
            onPress={() => setTab('tokens')}
            size="sm"
            variant={tab === 'tokens' ? undefined : 'outlined'}
          >
            Tokens
          </Button>
          <Button
            accessibilityState={{ selected: tab === 'pools' }}
            flex={1}
            onPress={() => setTab('pools')}
            size="sm"
            variant={tab === 'pools' ? undefined : 'outlined'}
          >
            Pools
          </Button>
        </XStack>

        <Text fontSize={13} fontWeight="600">
          {searching ? `Results for “${normalized}”` : 'Trending on Solana'}
        </Text>

        {error ? (
          <Card backgroundColor="red-200" borderColor="red-700" borderWidth={1} gap={8} p={12}>
            <Text accessibilityLiveRegion="polite" color="red-900" fontSize={12}>
              {error}
            </Text>
            <Button onPress={() => void active.refetch()} size="sm" variant="outlined">
              Try again
            </Button>
          </Card>
        ) : null}

        {active.isPending ? (
          <Text color="color-10" fontSize={12}>
            Loading radar…
          </Text>
        ) : null}

        {empty ? (
          <Card gap={4} p={16}>
            <Text fontWeight="600" fontSize={13}>
              {searching ? 'No token or pool matches that search' : 'Nothing trending right now'}
            </Text>
            <Text color="color-10" fontSize={11}>
              {searching ? 'Try a symbol like BONK, or paste a full Solana mint address.' : 'Refresh in a minute.'}
            </Text>
          </Card>
        ) : null}

        {!active.isPending && !empty && feed ? (
          tab === 'tokens' ? (
            <YStack gap={12}>
              {feed.tokens.length === 0 ? (
                <Text color="color-10" fontSize={12}>
                  No tokens in this feed.
                </Text>
              ) : (
                feed.tokens.map((token) => (
                  <TokenRow key={token.address} onPress={() => openToken(token.address)} token={token} />
                ))
              )}
            </YStack>
          ) : (
            <YStack gap={12}>
              {feed.pools.length === 0 ? (
                <Text color="color-10" fontSize={12}>
                  No pools in this feed.
                </Text>
              ) : (
                feed.pools.map((pool) => (
                  <PoolRow
                    key={pool.address}
                    onPress={pool.base_address ? () => openToken(pool.base_address!) : undefined}
                    pool={pool}
                  />
                ))
              )}
            </YStack>
          )
        ) : null}

        <YStack borderColor="border-color" borderTopWidth={1} gap={6} pt={12}>
          <Text color="color-10" fontSize={11}>
            {DATA_ATTRIBUTION}
          </Text>
          {feed ? (
            <Text color="color-10" fontSize={11}>
              {`${feed.receipt.endpoint} · fetched ${new Date(feed.receipt.fetched_at * 1000).toLocaleString()}`}
            </Text>
          ) : null}
        </YStack>
      </YStack>
    </ScrollView>
  )
}
