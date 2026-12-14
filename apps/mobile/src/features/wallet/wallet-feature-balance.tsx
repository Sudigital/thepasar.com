import Ionicons from '@expo/vector-icons/Ionicons'
import type { Lamports } from '@solana/kit'
import { Account } from '@wallet-ui/react-native-kit'
import { Button, Card, Text, XStack, useTheme } from 'tamagui'

import { useGetBalance } from '@/features/wallet/data-access/use-get-balance'
import { formatError } from './util/format-error'
import { WalletUiStatusAlert } from './ui/wallet-ui-status-alert'

export const LAMPORTS_PER_SOL = 1_000_000_000n
function formatLamports(lamports: Lamports) {
  const fractional = lamports % LAMPORTS_PER_SOL
  const whole = lamports / LAMPORTS_PER_SOL

  if (fractional === 0n) {
    return `${whole.toLocaleString()} SOL`
  }

  const fractionalDisplay = fractional.toString().padStart(9, '0').replace(/0+$/, '')
  return `${whole.toLocaleString()}.${fractionalDisplay} SOL`
}

export function WalletFeatureBalance({ account }: { account: Account }) {
  const theme = useTheme()
  const tint = theme['accent-background']?.val ?? theme.color.val
  const balance = useGetBalance(account.address)
  const value = balance.data?.value
  const balanceText = value !== undefined ? formatLamports(value) : balance.isError ? 'Unable to load' : 'Loading…'
  // A failed refetch keeps the last value, so say so rather than passing it off as current.
  const isStale = value !== undefined && balance.isError

  return (
    <Card gap={8} p={16}>
      <XStack items="center" justify="space-between">
        <Text fontWeight="600">Balance</Text>
        <Button backgroundColor="transparent" disabled={balance.isFetching} onPress={() => void balance.refetch()}>
          <Ionicons color={tint} name="refresh-outline" size={18} />
        </Button>
      </XStack>
      <Text fontSize={20} fontWeight="600">
        {balanceText}
      </Text>
      {isStale ? (
        <Text color="color-10" fontSize={12}>
          Last known value; refresh failed.
        </Text>
      ) : null}
      {balance.isError ? (
        <WalletUiStatusAlert description={formatError(balance.error)} status="danger" title="Balance error" />
      ) : null}
    </Card>
  )
}
