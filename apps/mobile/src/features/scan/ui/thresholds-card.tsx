import { Card, Text, XStack, YStack } from 'tamagui'

import { thresholdRows } from '@/features/scan/data-access/scan-client'
import type { SafetyThresholds } from '@/lib/api-types'

export function ThresholdsCard({ thresholds }: { thresholds?: SafetyThresholds }) {
  const rows = thresholdRows(thresholds)
  if (rows.length === 0) return null

  return (
    <Card gap={8} p={16}>
      <YStack gap={2}>
        <Text fontSize={13} fontWeight="700">
          Thresholds in force
        </Text>
        <Text color="color-10" fontSize={11}>
          The ten values the verdict was computed against.
        </Text>
      </YStack>
      {rows.map((row) => (
        <XStack items="center" justify="space-between" key={row.label}>
          <Text color="color-11" fontSize={11}>
            {row.label}
          </Text>
          <Text fontSize={12} style={{ fontVariant: ['tabular-nums'] }}>
            {row.value}
          </Text>
        </XStack>
      ))}
    </Card>
  )
}
