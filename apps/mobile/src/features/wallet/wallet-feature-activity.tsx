import Ionicons from '@expo/vector-icons/Ionicons'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import type { Account } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Card, Separator, Text, XStack, YStack, useTheme } from 'tamagui'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useGetTransactionSignatures } from '@/features/wallet/data-access/use-get-transaction-signatures'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletUiStatusAlert } from '@/features/wallet/ui/wallet-ui-status-alert'
import { formatTime, getTransactionStatus, groupTransactionsByDate } from '@/features/wallet/util/activity'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'

export function WalletFeatureActivity() {
  const wallet = useMobileWallet()
  const { account, connect } = wallet
  const insets = useSafeAreaInsets()

  return (
    <ScrollView
      contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32, paddingTop: insets.top + 16 }}
      style={{ flex: 1 }}
    >
      <YStack gap={16}>
        <Text fontSize={24} fontWeight="700">
          Activity
        </Text>
        {account ? (
          <WalletFeatureActivityList account={account} />
        ) : (
          <>
            <Text color="color-10">The ledger of a Solana wallet on the active cluster.</Text>
            <Card gap={12} p={16}>
              <Text fontWeight="600">No wallet connected</Text>
              <Text color="color-10">Connect a wallet to read its recent transactions and sealed checks.</Text>
              <WalletUiConnectButton connect={connect}>Connect wallet</WalletUiConnectButton>
            </Card>
          </>
        )}
      </YStack>
    </ScrollView>
  )
}

function WalletFeatureActivityList({ account }: { account: Account }) {
  const { cluster } = useAppCluster()
  const theme = useTheme()
  const router = useRouter()
  const activity = useGetTransactionSignatures(account.address)
  const transactions = activity.data
  const groups = groupTransactionsByDate(transactions ?? [])
  // A failed refetch keeps the last list, so say so rather than passing it off as current.
  const isStale = transactions !== undefined && activity.isError
  const tint = theme['accent-background']?.val ?? theme.color.val
  const statusColor = (tone: 'danger' | 'muted' | 'success') =>
    tone === 'success'
      ? (theme['green-300']?.val ?? tint)
      : tone === 'danger'
        ? (theme['red-300']?.val ?? tint)
        : (theme['color-10']?.val ?? theme.color.val)

  return (
    <YStack gap={16}>
      <XStack items="center" justify="space-between" gap={12}>
        <Text color="color-10" flex={1}>
          Latest confirmed transactions on {cluster.label}.
        </Text>
        <Button
          accessibilityLabel="Refresh activity"
          backgroundColor="transparent"
          disabled={activity.isFetching}
          onPress={() => void activity.refetch()}
        >
          <Ionicons color={tint} name={activity.isFetching ? 'sync-outline' : 'refresh-outline'} size={18} />
        </Button>
      </XStack>

      {activity.isError ? (
        <WalletUiStatusAlert description={formatError(activity.error)} status="danger" title="Activity error" />
      ) : null}

      {activity.isLoading ? (
        <Text color="color-10">Loading activity…</Text>
      ) : transactions === undefined ? (
        // Without this branch a failed read falls through to the empty state and claims there is
        // no activity, which is indistinguishable from a genuinely empty history.
        <Text color="color-10">Unable to load activity.</Text>
      ) : groups.length ? (
        <YStack gap={16}>
          {isStale ? (
            <Text color="color-10" fontSize={12}>
              Last known activity; refresh failed.
            </Text>
          ) : null}
          {groups.map((group) => (
            <YStack gap={8} key={group.dateKey}>
              <Text color="color-10" fontSize={12}>
                {group.title}
              </Text>
              <Card overflow="hidden" p={0}>
                {group.transactions.map((transaction, index) => {
                  const explorerUrl = getExplorerUrl({
                    network: { id: cluster.id, url: cluster.url },
                    path: `/tx/${transaction.signature}`,
                    provider: 'solana',
                  })
                  const transactionStatus = getTransactionStatus(transaction)

                  return (
                    <YStack key={transaction.signature}>
                      <XStack
                        accessibilityHint="Opens this transaction in Solana Explorer."
                        accessibilityLabel={`Open transaction ${transaction.signature}`}
                        accessibilityRole="link"
                        items="center"
                        gap={12}
                        onPress={() => void Linking.openURL(explorerUrl)}
                        p={12}
                      >
                        <YStack flex={1} gap={4}>
                          <Text style={{ fontFamily: 'monospace' }} fontSize={12}>
                            {ellipsify(transaction.signature)}
                          </Text>
                          <Text color="color-10" fontSize={11}>
                            {transaction.memo ?? `Slot ${transaction.slot.toLocaleString()}`}
                          </Text>
                        </YStack>
                        <YStack items="flex-end" gap={4}>
                          <Text color={statusColor(transactionStatus.tone)} fontSize={11} fontWeight="600">
                            {transactionStatus.label}
                          </Text>
                          <Text color="color-10" fontSize={11}>
                            {formatTime(transaction.blockTime)}
                          </Text>
                        </YStack>
                        <Ionicons color={tint} name="open-outline" size={14} />
                      </XStack>
                      {index < group.transactions.length - 1 ? <Separator /> : null}
                    </YStack>
                  )
                })}
              </Card>
            </YStack>
          ))}
        </YStack>
      ) : (
        <Card gap={12} p={16}>
          <Text fontWeight="600">No recent activity</Text>
          <Text color="color-10">Seal a check on a token and it will appear in this ledger.</Text>
          <Button onPress={() => router.push('/')}>Scan a token</Button>
        </Card>
      )}
    </YStack>
  )
}
