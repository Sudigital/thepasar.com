import Ionicons from '@expo/vector-icons/Ionicons'
import { Account } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { Button, Card, Text, XStack, YStack, useTheme } from 'tamagui'

import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

export function WalletFeatureAccount({ account, disconnect }: { account: Account; disconnect: () => Promise<void> }) {
  const theme = useTheme()
  const tint = theme['accent-background']?.val ?? theme.color.val
  const label = account.label ?? 'Mobile wallet'
  const [error, setError] = useState<string | null>(null)
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const { data: skrDomain } = useGetPrimarySkrDomain(account.address)
  const { data: isSeekerVerified } = useHasSeekerGenesisToken(account.address)

  async function handleDisconnect() {
    if (isDisconnecting) return

    setIsDisconnecting(true)
    setError(null)
    try {
      await disconnect()
    } catch (caught) {
      setError(formatError(caught))
    } finally {
      setIsDisconnecting(false)
    }
  }

  return (
    <Card gap={12} p={16}>
      <XStack items="center" gap={12}>
        <YStack items="center" backgroundColor="blue-400" rounded={8} h={40} justify="center" w={40}>
          <Ionicons color={tint} name="wallet" size={20} />
        </YStack>
        <YStack flex={1} gap={4}>
          <Text fontWeight="600">{label}</Text>
          <Text color="color-10" style={{ fontFamily: 'monospace' }} fontSize={11} numberOfLines={1}>
            {skrDomain ? `${skrDomain} · ${ellipsify(account.address)}` : ellipsify(account.address)}
          </Text>
        </YStack>
        <Button
          accessibilityLabel="Disconnect wallet"
          backgroundColor="transparent"
          disabled={isDisconnecting}
          onPress={() => void handleDisconnect()}
        >
          <Ionicons color={tint} name="power" size={18} />
        </Button>
      </XStack>
      {isSeekerVerified ? (
        <Text color="green-100" fontSize={12}>
          Seeker verified
        </Text>
      ) : null}
      {error ? (
        <Text color="red-100" fontSize={12}>
          {error}
        </Text>
      ) : null}
    </Card>
  )
}
