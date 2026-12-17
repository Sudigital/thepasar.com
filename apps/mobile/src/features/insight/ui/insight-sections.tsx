import * as Linking from 'expo-linking'
import { Avatar, Card, Text, XStack, YStack } from 'tamagui'

import { friendlySectionError, poolWindowLabels, when } from '@/features/insight/data-access/insight-sections'
import {
  DATA_ATTRIBUTION,
  formatCompactUsd,
  formatPct,
  formatUsd,
  shortAddress,
} from '@/features/scan/data-access/scan-client'
import { SafetyMarginCard } from '@/features/scan/ui/safety-margin-card'
import { ThresholdsCard } from '@/features/scan/ui/thresholds-card'
import { VERDICT_STYLE } from '@/features/scan/ui/verdict-style'
import type { InsightReceipt, TokenInsight } from '@/lib/api-types'

export function InsightReceiptLine({ receipt }: { receipt?: InsightReceipt }) {
  if (!receipt) return null

  return (
    <Text color="color-10" fontSize={10} style={{ fontFamily: 'monospace' }}>
      {`Coingecko · ${receipt.endpoint} · fetched ${when(receipt.fetched_at)}`}
    </Text>
  )
}

export function InsightSectionError({ message }: { message?: string }) {
  if (!message) return null

  return (
    <Card backgroundColor="red-200" borderColor="red-700" borderWidth={1} p={12}>
      <Text accessibilityLiveRegion="polite" color="red-900" fontSize={12}>
        {friendlySectionError(message)}
      </Text>
    </Card>
  )
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <YStack gap={2} minW={90}>
      <Text color="color-10" fontSize={10}>
        {label}
      </Text>
      <Text fontSize={12} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
    </YStack>
  )
}

function open(url: string | null | undefined) {
  if (!url) return
  void Linking.openURL(url).catch(() => undefined)
}

function MetadataLink({ label, url }: { label: string; url: string | null | undefined }) {
  if (!url) return null
  return (
    <Text accessibilityRole="link" color="accent-background" fontSize={11} onPress={() => open(url)}>
      {label}
    </Text>
  )
}

export function OverviewSection({ insight }: { insight: TokenInsight }) {
  const token = insight.token
  const market = insight.market

  return (
    <YStack gap={12}>
      {token?.description ? (
        <Card p={14}>
          <Text fontSize={12}>{token.description}</Text>
        </Card>
      ) : null}

      {token && token.categories.length > 0 ? (
        <XStack flexWrap="wrap" gap={6}>
          {token.categories.slice(0, 6).map((category) => (
            <XStack backgroundColor="color-3" key={category} px={8} py={3} rounded={999}>
              <Text color="color-11" fontSize={10}>
                {category}
              </Text>
            </XStack>
          ))}
        </XStack>
      ) : null}

      <XStack flexWrap="wrap" gap={14}>
        <MetadataLink label="Website" url={token?.websites[0]} />
        <MetadataLink label="X" url={token?.twitter} />
        <MetadataLink label="Telegram" url={token?.telegram} />
      </XStack>

      {market ? (
        <Card gap={10} p={14}>
          <XStack flexWrap="wrap" gap={14}>
            <Stat label="FDV" value={formatCompactUsd(market.fdv)} />
            <Stat label="24h high" value={formatUsd(market.high_24h)} />
            <Stat label="24h low" value={formatUsd(market.low_24h)} />
            <Stat
              label="Pool age"
              value={market.pool_age_days == null ? 'n/a' : `${market.pool_age_days.toFixed(1)} d`}
            />
            <Stat label="Buys 24h" value={market.buys_24h?.toString() ?? 'n/a'} />
            <Stat label="Sells 24h" value={market.sells_24h?.toString() ?? 'n/a'} />
          </XStack>
          <InsightReceiptLine receipt={insight.receipts.market} />
          <InsightSectionError message={insight.errors.market} />
        </Card>
      ) : (
        <InsightSectionError message={insight.errors.market ?? 'No market data for this token.'} />
      )}

      {insight.news.length > 0 ? (
        <YStack gap={8}>
          <Text color="color-10" fontSize={11} fontWeight="600">
            Headlines
          </Text>
          {insight.news.slice(0, 4).map((item) => (
            <Card accessibilityRole="link" key={item.url} onPress={() => open(item.url)} p={12}>
              <YStack gap={4}>
                <Text fontSize={12} fontWeight="600">
                  {item.title}
                </Text>
                <Text color="color-10" fontSize={10}>
                  {[item.source, when(item.posted_at)].filter(Boolean).join(' · ')}
                </Text>
              </YStack>
            </Card>
          ))}
        </YStack>
      ) : null}
      <InsightSectionError message={insight.errors.news} />
      <InsightReceiptLine receipt={insight.receipts.news} />
    </YStack>
  )
}

export function SafetySection({ insight }: { insight: TokenInsight }) {
  const safety = insight.safety

  if (!safety) {
    return <InsightSectionError message={insight.errors.safety ?? 'No safety card for this token.'} />
  }

  const style = VERDICT_STYLE[safety.verdict]
  const holders = insight.holders

  return (
    <YStack gap={12}>
      <Card gap={10} p={14}>
        <XStack items="center" justify="space-between">
          <Text fontSize={14} fontWeight="700">
            Verdict
          </Text>
          <XStack
            backgroundColor={style.background}
            borderColor={style.border}
            borderWidth={1}
            px={10}
            py={4}
            rounded={999}
          >
            <Text color={style.text} fontSize={12} fontWeight="700">
              {style.label}
            </Text>
          </XStack>
        </XStack>
        {safety.reasons.map((reason) => (
          <Text fontSize={12} key={reason}>
            {`• ${reason}`}
          </Text>
        ))}
        {(safety.passed ?? []).map((item) => (
          <Text color="color-11" fontSize={11} key={item}>
            {`✓ ${item}`}
          </Text>
        ))}
        <Text color="color-10" fontSize={10} style={{ fontFamily: 'monospace' }}>
          {`Evidence ${safety.evidence_hash.slice(0, 24)}…`}
        </Text>
        <InsightReceiptLine receipt={insight.receipts.safety} />
      </Card>

      <SafetyMarginCard margins={safety.margins} />
      <ThresholdsCard thresholds={safety.thresholds} />

      {holders ? (
        <Card gap={8} p={14}>
          <Text fontSize={13} fontWeight="700">
            Holders
          </Text>
          <XStack flexWrap="wrap" gap={14}>
            <Stat label="Holders" value={holders.count?.toLocaleString() ?? 'n/a'} />
            <Stat label="Top 10" value={holders.top_10_pct == null ? 'n/a' : `${holders.top_10_pct.toFixed(1)}%`} />
            <Stat
              label="Next 10"
              value={holders.distribution?.next_10 == null ? 'n/a' : `${holders.distribution.next_10.toFixed(1)}%`}
            />
            <Stat
              label="Rest"
              value={holders.distribution?.rest == null ? 'n/a' : `${holders.distribution.rest.toFixed(1)}%`}
            />
          </XStack>
          {holders.top.slice(0, 10).map((holder) => (
            <XStack gap={8} items="center" justify="space-between" key={holder.address}>
              <Text color="color-11" fontSize={10} style={{ fontFamily: 'monospace' }} numberOfLines={1}>
                {holder.label ?? shortAddress(holder.address, 5)}
              </Text>
              <Text fontSize={11} style={{ fontVariant: ['tabular-nums'] }}>
                {holder.percentage == null ? 'n/a' : `${holder.percentage.toFixed(2)}%`}
              </Text>
            </XStack>
          ))}
          <InsightReceiptLine receipt={insight.receipts.holders} />
          <InsightSectionError message={insight.errors.holders} />
        </Card>
      ) : (
        <InsightSectionError message={insight.errors.holders} />
      )}

      <Text color="color-10" fontSize={10}>
        {DATA_ATTRIBUTION}
      </Text>
    </YStack>
  )
}

export function MarketSection({ insight }: { insight: TokenInsight }) {
  const market = insight.market
  const context = insight.market_context

  return (
    <YStack gap={12}>
      {market ? (
        <Card gap={10} p={14}>
          <XStack flexWrap="wrap" gap={14}>
            <Stat label="Price" value={formatUsd(market.price_usd)} />
            <Stat label="24h" value={formatPct(market.change_24h)} />
            <Stat label="Market cap" value={formatCompactUsd(market.market_cap)} />
            <Stat label="FDV" value={formatCompactUsd(market.fdv)} />
            <Stat label="Volume 24h" value={formatCompactUsd(market.volume_24h)} />
            <Stat label="Liquidity" value={formatCompactUsd(market.liquidity_usd)} />
            <Stat label="Buys" value={market.buys_24h?.toString() ?? 'n/a'} />
            <Stat label="Sells" value={market.sells_24h?.toString() ?? 'n/a'} />
          </XStack>
          <InsightReceiptLine receipt={insight.receipts.market} />
        </Card>
      ) : null}
      <InsightSectionError message={insight.errors.market} />

      {context?.global ? (
        <Card gap={10} p={14}>
          <Text fontSize={13} fontWeight="700">
            Market context
          </Text>
          <XStack flexWrap="wrap" gap={14}>
            <Stat label="Total cap" value={formatCompactUsd(context.global.total_market_cap_usd)} />
            <Stat label="Total volume" value={formatCompactUsd(context.global.total_volume_usd)} />
            <Stat label="Cap 24h" value={formatPct(context.global.market_cap_change_percentage_24h_usd)} />
            <Stat
              label="BTC dom."
              value={context.global.btc_dominance == null ? 'n/a' : `${context.global.btc_dominance.toFixed(1)}%`}
            />
            <Stat
              label="ETH dom."
              value={context.global.eth_dominance == null ? 'n/a' : `${context.global.eth_dominance.toFixed(1)}%`}
            />
            <Stat label="Active coins" value={context.global.active_cryptocurrencies?.toLocaleString() ?? 'n/a'} />
          </XStack>
          <InsightReceiptLine receipt={insight.receipts.market_context} />
        </Card>
      ) : null}
      <InsightSectionError message={insight.errors.market_context} />

      {context ? (
        <YStack gap={8}>
          {[
            { title: 'Top gainers', items: context.gainers },
            { title: 'Top losers', items: context.losers },
            { title: 'Trending searches', items: context.trending },
          ].map((group) => (
            <Card gap={6} key={group.title} p={14}>
              <Text fontSize={12} fontWeight="700">
                {group.title}
              </Text>
              {group.items.length === 0 ? (
                <Text color="color-10" fontSize={11}>
                  No rows.
                </Text>
              ) : (
                group.items.slice(0, 5).map((item) => (
                  <XStack gap={8} items="center" justify="space-between" key={item.id}>
                    <XStack flex={1} gap={8} items="center">
                      {item.image ? (
                        <Avatar size={20}>
                          <Avatar.Image src={item.image} />
                        </Avatar>
                      ) : null}
                      <Text fontSize={11} numberOfLines={1}>
                        {`${item.symbol} · ${item.name}`}
                      </Text>
                    </XStack>
                    <Text fontSize={11} style={{ fontVariant: ['tabular-nums'] }}>
                      {formatPct(item.change_24h)}
                    </Text>
                  </XStack>
                ))
              )}
            </Card>
          ))}
        </YStack>
      ) : null}
    </YStack>
  )
}

export function PoolsSection({ insight }: { insight: TokenInsight }) {
  return (
    <YStack gap={10}>
      {insight.pools.length === 0 ? (
        <InsightSectionError message={insight.errors.pools ?? 'No pools indexed for this token.'} />
      ) : (
        insight.pools.slice(0, 8).map((pool) => (
          <Card gap={8} key={pool.address} p={14}>
            <XStack items="center" justify="space-between">
              <Text flex={1} fontSize={12} fontWeight="700" numberOfLines={1}>
                {pool.name ?? shortAddress(pool.address, 5)}
              </Text>
              <Text color="color-10" fontSize={10}>
                {pool.dex ?? 'DEX'}
              </Text>
            </XStack>
            <XStack flexWrap="wrap" gap={14}>
              <Stat label="Reserve" value={formatCompactUsd(pool.reserve_usd)} />
              <Stat label="Volume" value={formatCompactUsd(pool.volume_usd)} />
              <Stat label="Change" value={formatPct(pool.price_change_pct)} />
              <Stat label="Buys" value={pool.buys?.toString() ?? 'n/a'} />
              <Stat label="Sells" value={pool.sells?.toString() ?? 'n/a'} />
              <Stat label="Traders" value={pool.unique_traders?.toString() ?? 'n/a'} />
            </XStack>
            <XStack flexWrap="wrap" gap={6}>
              {poolWindowLabels(pool).map((window) => {
                const point = pool.windows[window]
                return (
                  <XStack backgroundColor="color-3" gap={6} key={window} px={8} py={3} rounded={6}>
                    <Text color="color-10" fontSize={9}>
                      {window}
                    </Text>
                    <Text fontSize={9}>{formatPct(point?.price_change_pct)}</Text>
                    <Text color="color-10" fontSize={9}>
                      {formatCompactUsd(point?.volume_usd)}
                    </Text>
                  </XStack>
                )
              })}
            </XStack>
          </Card>
        ))
      )}
      {insight.pools.length > 0 ? null : <InsightSectionError message={insight.errors.pools} />}
      <InsightReceiptLine receipt={insight.receipts.pools} />
    </YStack>
  )
}

export function ActivitySection({ insight }: { insight: TokenInsight }) {
  return (
    <YStack gap={12}>
      {insight.traders.length > 0 ? (
        <Card gap={8} p={14}>
          <Text fontSize={13} fontWeight="700">
            Top traders
          </Text>
          {insight.traders.slice(0, 8).map((trader) => (
            <XStack
              accessibilityRole={trader.explorer_url ? 'link' : undefined}
              gap={8}
              items="center"
              justify="space-between"
              key={trader.address}
              onPress={() => open(trader.explorer_url)}
            >
              <Text color="color-11" fontSize={10} style={{ fontFamily: 'monospace' }} numberOfLines={1}>
                {shortAddress(trader.address, 5)}
              </Text>
              <Text fontSize={11}>{formatCompactUsd(trader.realized_pnl_usd)}</Text>
              <Text color="color-10" fontSize={10}>
                {`${trader.total_buy_count ?? 0}/${trader.total_sell_count ?? 0}`}
              </Text>
            </XStack>
          ))}
          <InsightReceiptLine receipt={insight.receipts.traders} />
          <InsightSectionError message={insight.errors.traders} />
        </Card>
      ) : null}

      {insight.trades.length > 0 ? (
        <Card gap={8} p={14}>
          <Text fontSize={13} fontWeight="700">
            Recent trades
          </Text>
          {insight.trades.slice(0, 10).map((trade) => (
            <XStack
              gap={8}
              items="center"
              justify="space-between"
              key={trade.tx_hash ?? `${trade.timestamp}-${trade.volume_usd}`}
            >
              <Text color="color-10" fontSize={10}>
                {when(trade.timestamp)}
              </Text>
              <Text fontSize={11}>{trade.kind ?? 'trade'}</Text>
              <Text fontSize={11} style={{ fontVariant: ['tabular-nums'] }}>
                {formatCompactUsd(trade.volume_usd)}
              </Text>
              <Text color="color-10" fontSize={10}>
                {trade.dex ?? 'DEX'}
              </Text>
            </XStack>
          ))}
          <InsightReceiptLine receipt={insight.receipts.trades} />
          <InsightSectionError message={insight.errors.trades} />
        </Card>
      ) : null}

      {insight.traders.length === 0 && insight.trades.length === 0 ? (
        <InsightSectionError
          message={insight.errors.traders ?? insight.errors.trades ?? 'No trades indexed for this token.'}
        />
      ) : null}

      <Text color="color-10" fontSize={10}>
        {DATA_ATTRIBUTION}
      </Text>
    </YStack>
  )
}
