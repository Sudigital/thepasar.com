import { type ReactNode, useState } from 'react'
import { Button, Card, Input, Text, YStack } from 'tamagui'

import { formatError } from '@/features/wallet/util/format-error'
import { ToolsUiStatusAlert } from '@/features/tools/ui/tools-ui-status-alert'

export type ToolsActionStatus = {
  description: string
  status: 'danger' | 'success'
  title: string
}

export function ToolsUiActionCard({
  actionLabel,
  defaultText,
  description,
  isLoading,
  onSubmit,
  renderExtra,
  title,
}: {
  actionLabel: string
  defaultText: string
  description: string
  isLoading: boolean
  onSubmit(text: string): Promise<ToolsActionStatus>
  renderExtra?: (text: string) => ReactNode
  title: string
}) {
  const [status, setStatus] = useState<ToolsActionStatus | null>(null)
  const [text, setText] = useState(defaultText)
  const submitDisabled = !text.trim() || isLoading

  return (
    <Card gap={12} p={16}>
      <YStack gap={4}>
        <Text fontSize={16} fontWeight="600">
          {title}
        </Text>
        <Text color="color-10" fontSize={12}>
          {description}
        </Text>
      </YStack>
      {renderExtra?.(text)}
      <Input disabled={isLoading} onChangeText={setText} placeholder="Text" value={text} />
      {status ? <ToolsUiStatusAlert {...status} /> : null}
      <Button
        disabled={submitDisabled}
        onPress={() => {
          const value = text.trim()
          if (!value || isLoading) return

          void (async () => {
            try {
              setStatus(null)
              setStatus(await onSubmit(value))
            } catch (caught) {
              setStatus({
                description: formatError(caught),
                status: 'danger',
                title: `${title} failed`,
              })
            }
          })()
        }}
      >
        {isLoading ? 'Working…' : actionLabel}
      </Button>
    </Card>
  )
}
