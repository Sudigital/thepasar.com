import { Avatar, Button, Card, Separator, Text, XStack, YStack } from 'tamagui'

import {
  DATA_ATTRIBUTION,
  formatCompactUsd,
  formatPct,
  formatUsd,
  passedChecks,
  shortAddress,
} from '@/features/scan/data-access/scan-client'
import { SafetyMarginCard } from '@/features/scan/ui/safety-margin-card'
import { SealedStamp } from '@/features/scan/ui/sealed-stamp'
import { ThresholdsCard } from '@/features/scan/ui/thresholds-card'
import { VERDICT_STYLE } from '@/features/scan/ui/verdict-style'
import type { ScanResult } from '@/lib/api-types'

export function ScanResultCard({
  onOpenDossier,
  onSeal,
  onShareProof,
  result,
  sealError,
  sealedUrl,
  sealing,
  signature,
}: {
  onOpenDossier(): void
  onSeal(): void
  onShareProof(): void
  result: ScanResult
  sealError: string | null
  sealedUrl: string | null
  sealing: boolean
  signature: string | null
}) {
  const evidence = result.evidence
  const style = VERDICT_STYLE[result.verdict]
  const title = evidence.name ?? evidence.symbol ?? 'This token'
  const passed = passedChecks(result)
  const facts = [
    { label: 'Price', value: formatUsd(evidence.price_usd) },
    { label: '24h', value: formatPct(evidence.change_24h) },
    { label: 'Liquidity', value: formatCompactUsd(evidence.liquidity_usd) },
    { label: 'Top 10', value: evidence.top10_holder_pct == null ? 'n/a' : `${evidence.top10_holder_pct.toFixed(1)}%` },
    { label: 'GT score', value: evidence.gt_score == null ? 'n/a' : evidence.gt_score.toFixed(0) },
    {
      label: 'Dev holding',
      value: evidence.developer_holding_pct == null ? 'n/a' : `${evidence.developer_holding_pct.toFixed(1)}%`,
    },
  ]

  return (
    <YStack gap={12}>
      <Card accessibilityLabel={`Scan result for ${title}`} borderColor={style.border} borderWidth={1} gap={14} p={16}>
        <XStack items="flex-start" justify="space-between" gap={12}>
          <XStack items="center" gap={10}>
            <Avatar rounded={10} size={44}>
              {evidence.image_url ? <Avatar.Image accessibilityIgnoresInvertColors src={evidence.image_url} /> : null}
              <Avatar.Fallback backgroundColor="color-5" items="center" justify="center">
                <Text fontSize={13} fontWeight="700">
                  {title.slice(0, 2).toUpperCase()}
                </Text>
              </Avatar.Fallback>
            </Avatar>
            <YStack gap={2}>
              <Text fontSize={17} fontWeight="700">
                {title}
              </Text>
              <Text color="color-10" fontSize={11} style={{ fontFamily: 'monospace' }}>
                {shortAddress(evidence.address, 5)}
              </Text>
            </YStack>
          </XStack>
          <YStack items="flex-end" gap={4}>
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
            <Text color="color-10" fontSize={10}>
              Verdict by ThePasar
            </Text>
          </YStack>
        </XStack>

        <Card backgroundColor="color-2" gap={8} p={12}>
          <Text fontSize={12} fontWeight="700">
            {result.reasons.length > 0 ? 'Reasons' : 'No flags'}
          </Text>
          {result.reasons.length > 0 ? (
            result.reasons.map((reason) => (
              <XStack gap={8} key={reason}>
                <Text color={style.text} fontSize={12}>
                  •
                </Text>
                <Text flex={1} fontSize={12}>
                  {reason}
                </Text>
              </XStack>
            ))
          ) : (
            <Text color="color-10" fontSize={12}>
              No flags in the available facts.
            </Text>
          )}
        </Card>

        {passed.length > 0 ? (
          <Card backgroundColor="color-2" gap={8} p={12}>
            <Text fontSize={12} fontWeight="700">
              Passed checks
            </Text>
            {passed.map((item) => (
              <XStack gap={8} key={item}>
                <Text color="green-900" fontSize={12}>
                  •
                </Text>
                <Text flex={1} fontSize={12}>
                  {item}
                </Text>
              </XStack>
            ))}
          </Card>
        ) : null}

        <YStack gap={8}>
          <XStack gap={8} justify="space-between">
            {facts.slice(0, 3).map((fact) => (
              <YStack flex={1} gap={2} key={fact.label}>
                <Text color="color-10" fontSize={10}>
                  {fact.label}
                </Text>
                <Text fontSize={12} style={{ fontVariant: ['tabular-nums'] }}>
                  {fact.value}
                </Text>
              </YStack>
            ))}
          </XStack>
          <XStack gap={8} justify="space-between">
            {facts.slice(3).map((fact) => (
              <YStack flex={1} gap={2} key={fact.label}>
                <Text color="color-10" fontSize={10}>
                  {fact.label}
                </Text>
                <Text fontSize={12} style={{ fontVariant: ['tabular-nums'] }}>
                  {fact.value}
                </Text>
              </YStack>
            ))}
          </XStack>
        </YStack>

        <Separator />

        <XStack items="center" gap={8} justify="space-between">
          <YStack gap={2}>
            <Text color="color-10" fontSize={10}>
              Evidence hash
            </Text>
            <Text fontSize={11} style={{ fontFamily: 'monospace' }}>
              {result.evidence_hash.slice(0, 16)}…
            </Text>
          </YStack>
          <Text color="color-10" fontSize={10}>
            {`Observed ${new Date(evidence.observed_at * 1000).toLocaleString()}`}
          </Text>
        </XStack>

        <XStack gap={8} flexWrap="wrap">
          <Button flex={1} onPress={onOpenDossier}>
            Open dossier
          </Button>
          <Button flex={1} onPress={onShareProof} variant="outlined">
            Share proof
          </Button>
        </XStack>

        {sealedUrl && signature ? (
          <SealedStamp explorerUrl={sealedUrl} signature={signature} />
        ) : (
          <Button disabled={sealing} onPress={onSeal} theme="active">
            {sealing ? 'Sealing…' : 'Seal check on Solana'}
          </Button>
        )}

        {sealError ? (
          <Text accessibilityLiveRegion="polite" color="red-900" fontSize={11}>
            {sealError}
          </Text>
        ) : null}

        <Text color="color-10" fontSize={10}>
          {DATA_ATTRIBUTION}
        </Text>
      </Card>

      <SafetyMarginCard margins={result.margins} />
      <ThresholdsCard thresholds={result.thresholds} />
    </YStack>
  )
}
