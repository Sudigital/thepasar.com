import { Stack } from 'expo-router/stack'
import { useTheme } from 'tamagui'

export default function SettingsLayout() {
  const theme = useTheme()
  const background = theme.background.val
  const color = theme.color.val

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: background },
        headerStyle: { backgroundColor: background },
        headerTintColor: color,
        headerTitleStyle: { color },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Settings' }} />
      <Stack.Screen name="cluster" options={{ title: 'Cluster' }} />
      <Stack.Screen name="wallet" options={{ title: 'Wallet' }} />
      <Stack.Screen name="activity" options={{ title: 'Activity' }} />
      <Stack.Screen name="wallet-lab/index" options={{ title: 'Wallet lab' }} />
      <Stack.Screen name="wallet-lab/wallet-actions" options={{ title: 'Wallet actions' }} />
    </Stack>
  )
}
