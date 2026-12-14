import type { Account } from '@wallet-ui/react-native-kit'
import { YStack } from 'tamagui'

import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'
import { WalletFeatureBalance } from '@/features/wallet/wallet-feature-balance'

export function WalletFeatureConnected({ account, disconnect }: { account: Account; disconnect: () => Promise<void> }) {
  return (
    <YStack gap={16}>
      <WalletFeatureAccount account={account} disconnect={disconnect} />
      <WalletFeatureBalance account={account} />
    </YStack>
  )
}
