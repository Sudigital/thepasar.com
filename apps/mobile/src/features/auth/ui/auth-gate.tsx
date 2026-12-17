import { usePrivy } from '@privy-io/expo'
import type { PropsWithChildren } from 'react'
import { Spinner, Text, YStack } from 'tamagui'

import { AuthFeatureSignIn } from '@/features/auth/ui/auth-feature-sign-in'

export function AuthGate({ children }: PropsWithChildren) {
  const { isReady, user } = usePrivy()

  if (!isReady) {
    return (
      <YStack items="center" gap={12} justify="center" flex={1}>
        <Spinner />
        <Text color="color-10" fontSize={12}>
          Restoring your session…
        </Text>
      </YStack>
    )
  }

  if (!user) {
    return <AuthFeatureSignIn />
  }

  return <>{children}</>
}
