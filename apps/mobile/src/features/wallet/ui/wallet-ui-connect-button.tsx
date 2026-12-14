import type { ReactNode } from 'react'
import { useState } from 'react'
import { Button, Text, YStack } from 'tamagui'

import { formatError } from '@/features/wallet/util/format-error'

export function WalletUiConnectButton({
  children = 'Connect wallet',
  connect,
}: {
  children?: ReactNode
  connect: () => Promise<unknown>
}) {
  const [error, setError] = useState<string | null>(null)

  async function handleConnect() {
    try {
      setError(null)
      await connect()
    } catch (caught) {
      setError(formatError(caught))
    }
  }

  return (
    <YStack gap={8} w="100%">
      <Button onPress={() => void handleConnect()}>{typeof children === 'string' ? children : 'Connect wallet'}</Button>
      {error ? (
        <Text color="red-100" fontSize={12}>
          {error}
        </Text>
      ) : null}
    </YStack>
  )
}
