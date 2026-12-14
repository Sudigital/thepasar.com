import type { SolanaClusterId } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { Button, Card, Input, Text, YStack } from 'tamagui'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AppClusterSwitcher } from '@/features/core/ui/app-cluster-switcher'

export function SettingsFeatureCluster() {
  const { cluster, clusters, resetClusters, updateClusterUrl } = useAppCluster()
  const [selectedClusterId, setSelectedClusterId] = useState<SolanaClusterId>(cluster.id)
  const selectedCluster = clusters.find((item) => item.id === selectedClusterId) ?? clusters[0]
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<string | null>(null)
  const url = selectedCluster ? (draftUrls[selectedCluster.id] ?? selectedCluster.url) : ''

  return (
    <ScrollView contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32 }} style={{ flex: 1 }}>
      <YStack gap={16}>
        <Text color="color-10">
          Choose the RPC and wallet authorization target. A cluster with an empty URL stays visible but disabled.
        </Text>
        <Card p={16}>
          <AppClusterSwitcher
            onSelectCluster={(clusterId) => {
              setSelectedClusterId(clusterId)
              setStatus(null)
            }}
            selectedClusterId={selectedClusterId}
          />
        </Card>
        {selectedCluster ? (
          <Card gap={12} p={16}>
            <Text fontWeight="600">{`${selectedCluster.label} URL`}</Text>
            <Input
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              onChangeText={(value) => {
                setDraftUrls((current) => ({ ...current, [selectedCluster.id]: value }))
              }}
              placeholder="RPC URL"
              value={url}
            />
            {status ? <Text color="color-10">{status}</Text> : null}
            <Button
              onPress={() => {
                try {
                  updateClusterUrl(selectedCluster.id, url)
                  setDraftUrls((current) => {
                    const next = { ...current }
                    delete next[selectedCluster.id]
                    return next
                  })
                  setStatus(`${selectedCluster.label} URL updated.`)
                } catch (error) {
                  setStatus(error instanceof Error ? error.message : 'Unable to update cluster URL.')
                }
              }}
            >
              Update URL
            </Button>
            <Button
              backgroundColor="transparent"
              onPress={() => {
                resetClusters()
                setDraftUrls({})
                setStatus('Cluster settings reset to default.')
              }}
            >
              Reset to default
            </Button>
          </Card>
        ) : null}
      </YStack>
    </ScrollView>
  )
}
