import * as Linking from 'expo-linking'
import { Text, XStack } from 'tamagui'

import { shortAddress } from '@/features/scan/data-access/scan-client'

export function SealedStamp({ explorerUrl, signature }: { explorerUrl: string; signature: string }) {
  return (
    <XStack
      accessibilityHint="Opens this transaction in Solana Explorer."
      accessibilityLabel={`Sealed check ${signature}`}
      accessibilityRole="link"
      self="flex-start"
      items="center"
      backgroundColor="green-200"
      borderColor="green-700"
      rounded={8}
      borderWidth={1}
      gap={8}
      onPress={() => void Linking.openURL(explorerUrl)}
      px={12}
      py={8}
    >
      <Text color="green-900" fontWeight="600">
        Sealed
      </Text>
      <Text color="green-900" style={{ fontFamily: 'monospace' }} fontSize={11}>
        {shortAddress(signature, 6)}
      </Text>
    </XStack>
  )
}
