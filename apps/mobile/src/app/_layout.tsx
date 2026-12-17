import { PrivyProvider } from '@privy-io/expo'
import { Stack } from 'expo-router'
import { useEffect } from 'react'
import * as SplashScreen from 'expo-splash-screen'
import { TamaguiProvider, useTheme } from 'tamagui'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { PRIVY_APP_ID, PRIVY_CLIENT_ID } from '@/lib/privy'
import { tamaguiConfig } from '../../tamagui.config'

void SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function Layout() {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined)
  }, [])

  return (
    <TamaguiProvider config={tamaguiConfig} defaultTheme="dark">
      <PrivyProvider appId={PRIVY_APP_ID} clientId={PRIVY_CLIENT_ID || undefined}>
        <AppProviders>
          <AppStack />
        </AppProviders>
      </PrivyProvider>
    </TamaguiProvider>
  )
}

function AppStack() {
  const theme = useTheme()

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: theme.background.val },
        headerStyle: { backgroundColor: theme.background.val },
        headerTintColor: theme.color.val,
        headerTitleStyle: { color: theme.color.val },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="token/[address]" options={{ title: 'Token insight' }} />
    </Stack>
  )
}
