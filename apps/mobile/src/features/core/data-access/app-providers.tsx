import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { AppIdentity } from '@wallet-ui/react-native-kit'
import { MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { StatusBar } from 'expo-status-bar'
import type { PropsWithChildren, ReactNode } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { YStack, useTheme } from 'tamagui'

import { ClusterProvider, useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { createClusterProps } from '@/features/cluster/data-access/create-cluster-props'

const identity: AppIdentity = { name: 'Pasar Scan', uri: 'pasarsan://pasar-scan' }
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 30_000,
    },
  },
})
const clusterConfig = createClusterProps()

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ClusterProvider store={clusterConfig.store}>
          <AppWalletProviders>{children}</AppWalletProviders>
        </ClusterProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}

function AppWalletProviders({ children }: PropsWithChildren) {
  const { cluster } = useAppCluster()
  const theme = useTheme()

  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <YStack style={{ backgroundColor: theme.background.val, flex: 1 }}>
        {children}
        <StatusBar style="light" />
      </YStack>
    </MobileWalletProvider>
  )
}
