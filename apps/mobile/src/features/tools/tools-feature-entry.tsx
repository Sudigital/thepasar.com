import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { ScrollView } from 'react-native'
import { Card, Text, XStack, YStack, useTheme } from 'tamagui'

export function ToolsFeatureEntry() {
  const router = useRouter()
  const theme = useTheme()
  const tint = theme['accent-background']?.val ?? theme.color.val

  return (
    <ScrollView contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32 }} style={{ flex: 1 }}>
      <YStack gap={16}>
        <Text color="color-10">
          Run Mobile Wallet Adapter requests against the active cluster. These are the raw wallet actions behind the
          scan seal.
        </Text>
        <Card onPress={() => router.push('/settings/wallet-lab/wallet-actions')} p={16}>
          <XStack items="center" gap={12}>
            <Ionicons color={tint} name="wallet-outline" size={20} />
            <YStack flex={1} gap={4}>
              <Text fontWeight="600">Wallet actions</Text>
              <Text color="color-10" fontSize={12}>
                Sign in, sign a message, and send a transaction.
              </Text>
            </YStack>
            <Text color="color-10">›</Text>
          </XStack>
        </Card>
      </YStack>
    </ScrollView>
  )
}
