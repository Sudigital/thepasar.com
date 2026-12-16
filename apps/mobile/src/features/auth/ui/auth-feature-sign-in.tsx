import { Button, Card, Spinner, Text, XStack, YStack } from 'tamagui'

import { useWalletSignIn } from '@/features/auth/data-access/use-wallet-sign-in'
import { shortAddress } from '@/features/scan/data-access/scan-client'
import { hasPrivyClient } from '@/lib/privy'

export function AuthFeatureSignIn() {
  const { account, error, pending, signIn } = useWalletSignIn()

  return (
    <YStack gap={16} p={16}>
      <Card gap={10} p={16}>
        <Text fontSize={20} fontWeight="700">
          Sign in with your wallet
        </Text>
        <Text color="color-10" fontSize={13}>
          Radar and the token dossier read from your ThePasar account. Your wallet signs a message; nothing is sent and
          no fee is paid.
        </Text>
        {account ? (
          <XStack items="center" gap={8}>
            <Text color="color-10" fontSize={12}>
              Wallet
            </Text>
            <Text fontSize={12} style={{ fontFamily: 'monospace' }}>
              {shortAddress(account.address.toString(), 5)}
            </Text>
          </XStack>
        ) : null}
        <Button
          accessibilityHint="Opens the wallet to sign the ThePasar sign-in message."
          accessibilityRole="button"
          disabled={pending}
          icon={pending ? <Spinner /> : undefined}
          onPress={() => void signIn()}
          theme="active"
        >
          {pending ? 'Waiting for the wallet…' : account ? 'Sign in' : 'Connect wallet and sign in'}
        </Button>
        {error ? (
          <Text accessibilityLiveRegion="polite" color="red-900" fontSize={12}>
            {error}
          </Text>
        ) : null}
      </Card>

      {hasPrivyClient ? null : (
        <Card backgroundColor="yellow-200" borderColor="yellow-700" gap={6} p={14}>
          <Text fontSize={12} fontWeight="700">
            Sign-in is not configured
          </Text>
          <Text fontSize={12}>
            Set EXPO_PUBLIC_PRIVY_CLIENT_ID from the Privy dashboard and enable wallet login, then rebuild the app.
            Scanning stays available without it.
          </Text>
        </Card>
      )}
    </YStack>
  )
}
