import { Card, Text, XStack, YStack } from 'tamagui'

import { formatMarginValue } from '@/features/scan/data-access/scan-client'
import type { SafetyMargin } from '@/lib/api-types'

export const BAND_STYLE = {
  ok: { background: 'green-200', border: 'green-700', label: 'OK', text: 'green-900' },
  caution: { background: 'yellow-200', border: 'yellow-700', label: 'Caution', text: 'yellow-900' },
  avoid: { background: 'red-200', border: 'red-700', label: 'Avoid', text: 'red-900' },
  unknown: { background: 'gray-200', border: 'gray-700', label: 'Unknown', text: 'gray-900' },
} as const

export function SafetyMarginCard({ margins }: { margins?: SafetyMargin[] }) {
  const rows = margins ?? []
  if (rows.length === 0) return null

  return (
    <Card accessibilityLabel="Verdict margin" gap={10} p={16}>
      <YStack gap={2}>
        <Text fontSize={13} fontWeight="700">
          What flips this verdict
        </Text>
        <Text color="color-10" fontSize={11}>
          Distance to the next band, computed by ThePasar.
        </Text>
      </YStack>
      {rows.map((margin) => {
        const style = BAND_STYLE[margin.band]
        return (
          <YStack borderColor="border-color" borderTopWidth={1} gap={4} key={margin.metric} pt={10}>
            <XStack items="center" gap={8} justify="space-between">
              <Text fontSize={13} fontWeight="600">
                {margin.label}
              </Text>
              <XStack items="center" gap={8}>
                <Text fontSize={13} style={{ fontVariant: ['tabular-nums'] }}>
                  {formatMarginValue(margin)}
                </Text>
                <XStack
                  backgroundColor={style.background}
                  borderColor={style.border}
                  borderWidth={1}
                  px={8}
                  py={2}
                  rounded={999}
                >
                  <Text color={style.text} fontSize={10} fontWeight="700">
                    {style.label}
                  </Text>
                </XStack>
              </XStack>
            </XStack>
            <Text color="color-10" fontSize={11}>
              {margin.summary}
            </Text>
            {margin.worsening ? (
              <Text color="color-11" fontSize={11}>
                {`Worsens to ${margin.worsening.next_verdict.replace('_', ' ')} in ${formatMarginValue({
                  ...margin,
                  value: margin.worsening.distance,
                  unit: margin.unit,
                })}`}
              </Text>
            ) : null}
            {margin.required_action ? (
              <Text color="yellow-100" fontSize={11}>
                {margin.required_action}
              </Text>
            ) : null}
          </YStack>
        )
      })}
    </Card>
  )
}
