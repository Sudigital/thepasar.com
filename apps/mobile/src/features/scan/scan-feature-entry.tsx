import type { Account } from '@wallet-ui/react-native-kit'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ScrollView, Share } from 'react-native'
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Card, Input, Text, XStack, YStack } from 'tamagui'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import { buildEvidenceProof } from '@/features/scan/data-access/evidence-proof'
import { readRecentScans, addRecentScan } from '@/features/scan/data-access/recent-scans-storage'
import { toRecentScan, type RecentScan } from '@/features/scan/data-access/recent-scans'
import { shortAddress, memoPayload } from '@/features/scan/data-access/scan-client'
import { ScanResultCard } from '@/features/scan/ui/scan-result-card'
import { QrScanner } from '@/features/scan/ui/qr-scanner'
import { ShellUiMark } from '@/features/shell/ui/shell-ui-mark'
import { useWalletSignAndSendTransaction } from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { formatError } from '@/features/wallet/util/format-error'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { publicApi } from '@/lib/api'
import type { ScanResult } from '@/lib/api-types'

export function ScanFeatureEntry() {
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const { account } = wallet
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()
  const [address, setAddress] = useState('')
  const [result, setResult] = useState<ScanResult | null>(null)
  const [recent, setRecent] = useState<RecentScan[]>(() => readRecentScans())
  const [scannerOpen, setScannerOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sealError, setSealError] = useState<string | null>(null)
  const [signature, setSignature] = useState<string | null>(null)

  const scan = useMutation({
    mutationFn: (mint: string) => publicApi.scan(mint),
    onSuccess: (scanResult) => {
      setResult(scanResult)
      setRecent(addRecentScan(toRecentScan(scanResult)))
      setSignature(null)
      setSealError(null)
      setError(null)
    },
    onError: (cause) => {
      setError(cause instanceof Error ? cause.message : 'Scan failed.')
    },
  })

  const { isPending: isSealing, mutateAsync: seal } = useWalletSignAndSendTransaction({
    account: account as Account,
    client,
    getTransactionSigner: wallet.getTransactionSigner,
  })

  function runScan(mint: string) {
    const value = mint.trim()
    if (!value || scan.isPending) return
    setError(null)
    scan.mutate(value)
  }

  async function handleShareProof() {
    if (!result) return
    const proof = buildEvidenceProof(result)
    await Share.share({ message: JSON.stringify(proof, null, 2), title: 'ThePasar evidence proof' })
  }

  async function handleSeal() {
    if (!result || !account) return
    setSealError(null)
    try {
      setSignature(await seal(memoPayload(result)))
    } catch (caught) {
      setSealError(formatError(caught))
    }
  }

  function openDossier(mint: string) {
    router.push({ pathname: '/token/[address]', params: { address: mint } })
  }

  const sealedUrl = signature
    ? getExplorerUrl({
        network: { id: cluster.id, url: cluster.url },
        path: `/tx/${signature}`,
        provider: 'solana',
      })
    : null

  return (
    <>
      <ScrollView
        contentContainerStyle={{ gap: 16, paddingBottom: 32, paddingTop: insets.top + 16 }}
        style={{ flex: 1 }}
      >
        <YStack gap={16} px={16}>
          <XStack items="center" justify="space-between">
            <XStack items="center" gap={10}>
              <ShellUiMark size={26} />
              <YStack gap={1}>
                <Text fontSize={18} fontWeight="700">
                  Pasar Scan
                </Text>
                <Text color="color-10" fontSize={11}>
                  Scan a Solana mint before you buy
                </Text>
              </YStack>
            </XStack>
            <ClusterUiSelect />
          </XStack>

          <Card gap={10} p={16}>
            <Text fontSize={12} fontWeight="600">
              Token mint
            </Text>
            <Input
              accessibilityLabel="Token mint address"
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setAddress}
              onSubmitEditing={() => runScan(address)}
              placeholder="Paste a Solana mint"
              value={address}
            />
            <XStack gap={8}>
              <Button disabled={scan.isPending} flex={1} onPress={() => runScan(address)} theme="active">
                {scan.isPending ? 'Inspecting…' : 'Scan token'}
              </Button>
              <Button accessibilityLabel="Scan a QR code" onPress={() => setScannerOpen(true)} variant="outlined">
                QR
              </Button>
            </XStack>
          </Card>

          {error ? (
            <Card backgroundColor="red-200" borderColor="red-700" borderWidth={1} gap={8} p={12}>
              <Text accessibilityLiveRegion="polite" color="red-900" fontSize={12}>
                {error}
              </Text>
              <Button onPress={() => runScan(address)} variant="outlined">
                Try again
              </Button>
            </Card>
          ) : null}

          {result ? (
            <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(220)}>
              <ScanResultCard
                onOpenDossier={() => openDossier(result.evidence.address)}
                onSeal={() => void handleSeal()}
                onShareProof={() => void handleShareProof()}
                result={result}
                sealError={sealError}
                sealedUrl={sealedUrl}
                sealing={isSealing}
                signature={signature}
              />
            </Animated.View>
          ) : (
            <Card gap={8} p={16}>
              <Text fontSize={13} fontWeight="700">
                Paste a mint or scan its QR
              </Text>
              <Text color="color-10" fontSize={12}>
                ThePasar reads CoinGecko facts, computes the verdict, and returns the evidence hash you can seal on
                Solana.
              </Text>
            </Card>
          )}

          {!account ? (
            <Card gap={8} p={16}>
              <Text fontSize={13} fontWeight="700">
                Connect a wallet to seal
              </Text>
              <Text color="color-10" fontSize={12}>
                Scanning works signed out. Sealing writes the check on Solana with your wallet.
              </Text>
              <WalletUiConnectButton connect={wallet.connect} />
            </Card>
          ) : null}

          {recent.length > 0 ? (
            <YStack gap={8}>
              <Text color="color-10" fontSize={11} fontWeight="600">
                Recent checks
              </Text>
              {recent.map((item) => (
                <Card
                  accessibilityRole="button"
                  key={`${item.address}-${item.scanned_at}`}
                  onPress={() => openDossier(item.address)}
                  p={12}
                >
                  <XStack items="center" justify="space-between" gap={8}>
                    <YStack flex={1} gap={2}>
                      <Text fontSize={13} fontWeight="600">
                        {item.name ?? item.symbol ?? shortAddress(item.address, 5)}
                      </Text>
                      <Text color="color-10" fontSize={10} style={{ fontFamily: 'monospace' }}>
                        {shortAddress(item.address, 5)}
                      </Text>
                    </YStack>
                    <Text color="color-10" fontSize={11}>
                      {item.verdict.replace('_', ' ')}
                    </Text>
                  </XStack>
                </Card>
              ))}
            </YStack>
          ) : null}
        </YStack>
      </ScrollView>

      <QrScanner
        onClose={() => setScannerOpen(false)}
        onMint={(mint) => {
          setScannerOpen(false)
          setAddress(mint)
          runScan(mint)
        }}
        visible={scannerOpen}
      />
    </>
  )
}
