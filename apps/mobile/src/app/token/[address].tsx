import { useLocalSearchParams } from 'expo-router'

import { AuthGate } from '@/features/auth/ui/auth-gate'
import { InsightFeatureEntry } from '@/features/insight/insight-feature-entry'

export default function TokenScreen() {
  const { address } = useLocalSearchParams<{ address: string }>()

  return (
    <AuthGate>
      <InsightFeatureEntry address={address ?? ''} />
    </AuthGate>
  )
}
