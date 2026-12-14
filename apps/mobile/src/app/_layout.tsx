import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router/js-tabs'
import * as SplashScreen from 'expo-splash-screen'
import { useEffect, type ComponentProps } from 'react'
import { type ColorValue } from 'react-native'
import { TamaguiProvider, useTheme } from 'tamagui'

import { AppProviders } from '@/features/core/data-access/app-providers'
import { tamaguiConfig } from '../../tamagui.config'

void SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function Layout() {
  useEffect(() => {
    void SplashScreen.hideAsync().catch(() => undefined)
  }, [])

  return (
    <TamaguiProvider config={tamaguiConfig} defaultTheme="dark">
      <AppProviders>
        <AppTabs />
      </AppProviders>
    </TamaguiProvider>
  )
}

type TabIconName = ComponentProps<typeof Ionicons>['name']

function TabIcon({ color, icon, size }: { color: ColorValue; icon: TabIconName; size: number }) {
  return <Ionicons color={color as string} name={icon} size={size} />
}

function AppTabs() {
  const theme = useTheme()
  const backgroundColor = theme.background.val
  const borderColor = theme['border-color']?.val ?? backgroundColor
  const color = theme.color.val
  const mutedColor = theme['color-10']?.val ?? color
  const activeColor = theme['accent-background']?.val ?? color

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor },
        tabBarActiveTintColor: activeColor,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: mutedColor,
        tabBarStyle: {
          backgroundColor,
          borderTopColor: borderColor,
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 8,
          paddingTop: 8,
        },
      }}
    >
      <Tabs.Screen
        name="(scan)"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon color={color} icon={focused ? 'scan' : 'scan-outline'} size={size} />
          ),
          title: 'Scan',
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon color={color} icon={focused ? 'time' : 'time-outline'} size={size} />
          ),
          title: 'Activity',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon color={color} icon={focused ? 'settings' : 'settings-outline'} size={size} />
          ),
          title: 'Settings',
        }}
      />
    </Tabs>
  )
}
