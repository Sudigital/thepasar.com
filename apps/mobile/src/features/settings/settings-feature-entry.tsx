import Ionicons from '@expo/vector-icons/Ionicons'
import { usePrivy } from '@privy-io/expo'
import { useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { type ComponentProps, useState } from 'react'
import { ScrollView } from 'react-native'
import { Button, Card, Separator, Text, XStack, YStack, useTheme } from 'tamagui'

import { signOut } from '@/features/auth/data-access/sign-out'

import packageJson from '../../../package.json'

type IconName = ComponentProps<typeof Ionicons>['name']

function SettingsRow({
  description,
  icon,
  onPress,
  title,
}: {
  description: string
  icon: IconName
  onPress(): void
  title: string
}) {
  const theme = useTheme()
  const tint = theme['accent-background']?.val ?? theme.color.val

  return (
    <XStack accessibilityRole="button" items="center" gap={12} onPress={onPress} p={16}>
      <Ionicons color={tint} name={icon} size={20} />
      <YStack flex={1} gap={4}>
        <Text fontWeight="600">{title}</Text>
        <Text color="color-10" fontSize={12}>
          {description}
        </Text>
      </YStack>
      <Text color="color-10">›</Text>
    </XStack>
  )
}

export function SettingsFeatureEntry() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const { logout, user } = usePrivy()
  const queryClient = useQueryClient()
  const [signingOut, setSigningOut] = useState(false)
  const appName = Constants.expoConfig?.name ?? 'Pasar Scan'
  const appVersion = packageJson.version

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut(logout, () => queryClient.clear())
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32 }} style={{ flex: 1 }}>
      <YStack gap={16}>
        <Card overflow="hidden" p={0}>
          <SettingsRow
            description={
              account ? `Connected as ${account.label ?? 'Mobile wallet'}` : 'Connect, balance, and disconnect'
            }
            icon="wallet-outline"
            onPress={() => router.push('/settings/wallet')}
            title="Wallet"
          />
          <Separator />
          <SettingsRow
            description="RPC and wallet authorization target"
            icon="server-outline"
            onPress={() => router.push('/settings/cluster')}
            title="Cluster"
          />
          <Separator />
          <SettingsRow
            description="Wallet transactions and sealed checks"
            icon="time-outline"
            onPress={() => router.push('/settings/activity')}
            title="Activity"
          />
          <Separator />
          <SettingsRow
            description="Sign in, sign messages, and send transactions"
            icon="flask-outline"
            onPress={() => router.push('/settings/wallet-lab')}
            title="Wallet lab"
          />
        </Card>
        {user ? (
          <Button
            accessibilityRole="button"
            disabled={signingOut}
            onPress={() => void handleSignOut()}
            variant="outlined"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        ) : null}
        <Text color="color-10" fontSize={11} style={{ textAlign: 'center' }}>
          {`${appName} v${appVersion}`}
        </Text>
      </YStack>
    </ScrollView>
  )
}
