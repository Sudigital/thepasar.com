import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Select } from 'tamagui'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'

export function ClusterUiSelect() {
  const { cluster: activeCluster, clusters, setCluster } = useAppCluster()
  const router = useRouter()

  return (
    <Select
      onValueChange={(value) => {
        if (String(value) === 'cluster-settings') {
          router.push('/settings/cluster')
          return
        }

        const next = String(value)
        const nextCluster = clusters.find((cluster) => cluster.id === next)
        if (nextCluster?.isEnabled) {
          setCluster(next as SolanaClusterId)
        }
      }}
      value={String(activeCluster.id)}
    >
      <Select.Trigger w={120}>
        <Select.Value placeholder={activeCluster.label} />
      </Select.Trigger>
      <Select.Content>
        <Select.Viewport>
          {clusters.map((cluster) => (
            <Select.Item disabled={!cluster.isEnabled} key={cluster.id} value={cluster.id}>
              <Select.ItemText>{cluster.label}</Select.ItemText>
            </Select.Item>
          ))}
          <Select.Item value="cluster-settings">
            <Select.ItemText>Cluster settings</Select.ItemText>
          </Select.Item>
        </Select.Viewport>
      </Select.Content>
    </Select>
  )
}
