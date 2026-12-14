import { Stack } from 'expo-router/stack'
import { useTheme } from 'tamagui'

export default function ScanLayout() {
  const theme = useTheme()

  return <Stack screenOptions={{ contentStyle: { backgroundColor: theme.background.val }, headerShown: false }} />
}
