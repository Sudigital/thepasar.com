import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView } from 'react-native'
import { Avatar, Button, Card, Text, XStack, YStack } from 'tamagui'

import { INSIGHT_TABS, TAB_LABELS, tabsFor, type InsightTab } from '@/features/insight/data-access/insight-sections'
import {
  ActivitySection,
  MarketSection,
  OverviewSection,
  PoolsSection,
  SafetySection,
} from '@/features/insight/ui/insight-sections'
import { DATA_ATTRIBUTION, formatPct, formatUsd, shortAddress } from '@/features/scan/data-access/scan-client'
import type { InsightTimeframe } from '@/lib/api'
import type { TokenInsight } from '@/lib/api-types'
import { useApi } from '@/lib/use-api'

const TIMEFRAMES: InsightTimeframe[] = ['1m', '5m', '15m', '1h', '1d']

export function InsightFeatureEntry({ address }: { address: string }) {
  const api = useApi()
  const queryClient = useQueryClient()
  const [timeframe, setTimeframe] = useState<InsightTimeframe>('1h')
  const [selected, setSelected] = useState<InsightTab>('overview')

  const queryKey = ['insight', address, timeframe] as const
  const query = useQuery({
    queryKey,
    queryFn: () => api.insights(address, timeframe),
    enabled: address.length > 0,
    staleTime: 60_000,
  })

  const refresh = useMutation({
    mutationFn: () => api.insights(address, timeframe, true),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data)
    },
  })

  const insight = query.data
  const tabs = insight ? tabsFor(insight) : INSIGHT_TABS
  const activeTab = tabs.includes(selected) ? selected : 'overview'

  const onRefresh = useCallback(() => {
    refresh.mutate()
  }, [refresh])

  if (!address) {
    return (
      <YStack p={16}>
        <Card p={16}>
          <Text fontSize={12}>No token address was provided.</Text>
        </Card>
      </YStack>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={{ gap: 12, padding: 16, paddingBottom: 40 }}
      refreshControl={<RefreshControl onRefresh={onRefresh} refreshing={refresh.isPending} />}
      style={{ flex: 1 }}
    >
      <InsightHeader insight={insight} />

      <XStack gap={6} flexWrap="wrap">
        {TIMEFRAMES.map((item) => (
          <Button
            accessibilityState={{ selected: item === timeframe }}
            key={item}
            onPress={() => setTimeframe(item)}

            theme={item === timeframe ? 'active' : undefined}
            variant={item === timeframe ? undefined : 'outlined'}
          >
            {item}
          </Button>
        ))}
      </XStack>

      {query.isPending ? (
        <Card p={16}>
          <Text color="color-10" fontSize={12}>
            Reading CoinGecko data…
          </Text>
        </Card>
      ) : query.isError ? (
        <Card backgroundColor="red-200" borderColor="red-700" borderWidth={1} gap={8} p={12}>
          <Text accessibilityLiveRegion="polite" color="red-900" fontSize={12}>
            {query.error instanceof Error ? query.error.message : 'The dossier could not load.'}
          </Text>
          <Button onPress={() => void query.refetch()} variant="outlined">
            Try again
          </Button>
        </Card>
      ) : insight ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <XStack gap={6}>
              {tabs.map((tab) => (
                <Button
                  accessibilityState={{ selected: tab === activeTab }}
                  key={tab}
                  onPress={() => setSelected(tab)}

                  theme={tab === activeTab ? 'active' : undefined}
                  variant={tab === activeTab ? undefined : 'outlined'}
                >
                  {TAB_LABELS[tab]}
                </Button>
              ))}
            </XStack>
          </ScrollView>

          {activeTab === 'overview' ? <OverviewSection insight={insight} /> : null}
          {activeTab === 'safety' ? <SafetySection insight={insight} /> : null}
          {activeTab === 'market' ? <MarketSection insight={insight} /> : null}
          {activeTab === 'pools' ? <PoolsSection insight={insight} /> : null}
          {activeTab === 'activity' ? <ActivitySection insight={insight} /> : null}

          <Text color="color-10" fontSize={10}>
            {DATA_ATTRIBUTION}
          </Text>
        </>
      ) : null}
    </ScrollView>
  )
}

function InsightHeader({ insight }: { insight?: TokenInsight }) {
  const token = insight?.token
  const market = insight?.market
  const title = token?.name ?? token?.symbol ?? (insight ? shortAddress(insight.address, 5) : 'Token insight')

  return (
    <Card gap={10} p={14}>
      <XStack items="center" gap={10}>
        <Avatar rounded={10} size={44}>
          {token?.image ? <Avatar.Image accessibilityIgnoresInvertColors src={token.image} /> : null}
          <Avatar.Fallback backgroundColor="color-5" items="center" justify="center">
            <Text fontSize={13} fontWeight="700">
              {title.slice(0, 2).toUpperCase()}
            </Text>
          </Avatar.Fallback>
        </Avatar>
        <YStack flex={1} gap={2}>
          <Text fontSize={16} fontWeight="700" numberOfLines={1}>
            {title}
          </Text>
          <Text color="color-10" fontSize={10} style={{ fontFamily: 'monospace' }}>
            {shortAddress(token?.address ?? insight?.address ?? '', 5)}
          </Text>
        </YStack>
        {market ? (
          <YStack items="flex-end" gap={2}>
            <Text fontSize={14} style={{ fontVariant: ['tabular-nums'] }}>
              {formatUsd(market.price_usd)}
            </Text>
            <Text color="color-10" fontSize={11}>
              {formatPct(market.change_24h)}
            </Text>
          </YStack>
        ) : null}
      </XStack>
    </Card>
  )
}
