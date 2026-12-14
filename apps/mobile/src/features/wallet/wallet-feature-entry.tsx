import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { ScrollView } from 'react-native'
import { Card, Text } from 'tamagui'

import { WalletFeatureConnected } from '@/features/wallet/wallet-feature-connected'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

export function WalletFeatureEntry() {
  const wallet = useMobileWallet()
  const { account, connect } = wallet

  return (
    <ScrollView contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32 }} style={{ flex: 1 }}>
      {account ? (
        <WalletFeatureConnected account={account} disconnect={wallet.disconnect} />
      ) : (
        <Card gap={12} p={16}>
          <Text fontWeight="600">No wallet connected</Text>
          <Text color="color-10">Connect a Solana wallet to seal checks and read its on-chain activity.</Text>
          <WalletUiConnectButton connect={connect}>Connect wallet</WalletUiConnectButton>
        </Card>
      )}
    </ScrollView>
  )
}
