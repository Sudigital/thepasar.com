import Ionicons from '@expo/vector-icons/Ionicons'
import { Tabs } from 'expo-router/js-tabs'
import { type ComponentProps } from 'react'
import { type ColorValue } from 'react-native'
import { useTheme } from 'tamagui'

type TabIconName = ComponentProps<typeof Ionicons>['name']

function TabIcon({ color, icon, size }: { color: ColorValue; icon: TabIconName; size: number }) {
  return <Ionicons color={color as string} name={icon} size={size} />
}

export default function TabsLayout() {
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
        name="index"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon color={color} icon={focused ? 'scan' : 'scan-outline'} size={size} />
          ),
          title: 'Scan',
        }}
      />
      <Tabs.Screen
        name="radar"
        options={{
          tabBarIcon: ({ color, focused, size }) => (
            <TabIcon color={color} icon={focused ? 'compass' : 'compass-outline'} size={size} />
          ),
          title: 'Radar',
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
