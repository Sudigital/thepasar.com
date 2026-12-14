import Ionicons from '@expo/vector-icons/Ionicons'
import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { Text, XStack, YStack, useTheme } from 'tamagui'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'

export function AppClusterSwitcher({
  onSelectCluster,
  selectedClusterId,
}: {
  onSelectCluster?: (clusterId: SolanaClusterId) => void
  selectedClusterId?: SolanaClusterId
}) {
  const { cluster: activeCluster, clusters, setCluster } = useAppCluster()
  const theme = useTheme()
  const activeColor = theme['accent-background']?.val ?? theme.color.val
  const selectedId = selectedClusterId ?? activeCluster.id

  return (
    <YStack gap={8}>
      {clusters.map((cluster) => {
        const isActive = activeCluster.id === cluster.id
        const isSelected = selectedId === cluster.id

        return (
          <XStack
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            items="center"
            borderColor={isSelected ? 'blue-700' : 'border-color'}
            rounded={8}
            borderWidth={1}
            gap={12}
            key={cluster.id}
            onPress={() => {
              onSelectCluster?.(cluster.id)
              if (cluster.isEnabled) {
                setCluster(cluster.id)
              }
            }}
            opacity={cluster.isEnabled ? 1 : 0.5}
            p={12}
          >
            <YStack flex={1} gap={4}>
              <XStack items="center" gap={8}>
                <Text fontWeight="600">{cluster.label}</Text>
                {isActive ? <Ionicons color={activeColor} name="checkmark-circle" size={15} /> : null}
              </XStack>
              <Text color="color-10" style={{ fontFamily: 'monospace' }} fontSize={11} numberOfLines={1}>
                {cluster.url || 'No RPC URL configured.'}
              </Text>
            </YStack>
            <Text color={isActive ? 'green-100' : 'color-10'} fontSize={11} fontWeight="600">
              {isActive ? 'Active' : cluster.isEnabled ? 'Ready' : 'Disabled'}
            </Text>
          </XStack>
        )
      })}
    </YStack>
  )
}
