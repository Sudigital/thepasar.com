import { AuthGate } from '@/features/auth/ui/auth-gate'
import { RadarFeatureEntry } from '@/features/radar/radar-feature-entry'

export default function Radar() {
  return (
    <AuthGate>
      <RadarFeatureEntry />
    </AuthGate>
  )
}
