import type { Account } from '@wallet-ui/react-native-kit'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated'
import { Avatar, Button, Card, Input, Separator, Text, XStack, YStack } from 'tamagui'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ClusterUiSelect } from '@/features/cluster/ui/cluster-ui-select'
import {
  formatCompactUsd,
  formatPercent,
  formatUsd,
  memoPayload,
  passedChecks,
  scanToken,
  shortAddress,
  type SafetyCheck,
} from '@/features/scan/data-access/scan-client'
import { SealedStamp } from '@/features/scan/ui/sealed-stamp'
import { ShellUiMark } from '@/features/shell/ui/shell-ui-mark'
import { useWalletSignAndSendTransaction } from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { formatError } from '@/features/wallet/util/format-error'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function formatObservedAt(observedAt: number) {
  if (!Number.isFinite(observedAt)) return '—'
  return timeFormatter.format(new Date(observedAt * 1000))
}

export function ScanFeatureEntry() {
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const { account, connect } = wallet
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()
  const [address, setAddress] = useState('')
  const [check, setCheck] = useState<SafetyCheck | null>(null)
  const [recent, setRecent] = useState<SafetyCheck[]>([])
  const [editing, setEditing] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sealError, setSealError] = useState<string | null>(null)
  const [signature, setSignature] = useState<string | null>(null)

  const verdictColors = {
    looks_ok: { bg: 'green-200', border: 'green-700', label: 'Looks OK', text: 'green-900' },
    caution: { bg: 'yellow-200', border: 'yellow-700', label: 'Caution', text: 'yellow-900' },
    avoid: { bg: 'red-200', border: 'red-700', label: 'Avoid', text: 'red-900' },
    unknown: { bg: 'gray-200', border: 'gray-700', label: 'Unknown', text: 'gray-900' },
  } as const

  const { isPending: isSealing, mutateAsync: seal } = useWalletSignAndSendTransaction({
    account: account as Account,
    client,
    getTransactionSigner: wallet.getTransactionSigner,
  })

  async function handleScan() {
    const value = address.trim()
    if (!value || pending) return
    setPending(true)
    setError(null)
    setSealError(null)
    setSignature(null)
    try {
      const result = await scanToken(value)
      setCheck(result)
      setRecent((previous) =>
        [result, ...previous.filter((item) => item.evidence_hash !== result.evidence_hash)].slice(0, 5),
      )
      setEditing(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Scan failed.')
      setEditing(true)
    } finally {
      setPending(false)
    }
  }

  async function handleSeal() {
    if (!check || !account) return
    setError(null)
    setSealError(null)
    try {
      setSignature(await seal(memoPayload(check)))
    } catch (caught) {
      setSealError(formatError(caught))
    }
  }

  function openRecent(item: SafetyCheck) {
    setCheck(item)
    setAddress(item.evidence.address)
    setSignature(null)
    setError(null)
    setSealError(null)
    setEditing(false)
  }

  const evidence = check?.evidence
  const verdict = check ? verdictColors[check.verdict] : null
  const name = evidence?.name ?? evidence?.symbol ?? 'Token'
  const passed = check ? passedChecks(check) : []
  const showInput = editing || !check
  const sealedUrl = signature
    ? getExplorerUrl({
        network: { id: cluster.id, url: cluster.url },
        path: `/tx/${signature}`,
        provider: 'solana',
      })
    : null
  const facts = evidence
    ? [
        { label: 'Price', value: formatUsd(evidence.price_usd) },
        { label: '24h', value: formatPercent(evidence.change_24h) },
        { label: 'Liquidity', value: formatCompactUsd(evidence.liquidity_usd) },
        { label: 'Top 10', value: formatPercent(evidence.top10_holder_pct) },
        { label: 'GT score', value: evidence.gt_score?.toFixed(1) ?? 'n/a' },
        { label: 'Dev hold', value: formatPercent(evidence.developer_holding_pct) },
      ]
    : []

  return (
    <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 32, paddingTop: insets.top + 16 }} style={{ flex: 1 }}>
      <YStack gap={16} px={16}>
        <XStack items="center" gap={12} justify="space-between">
          <XStack items="center" gap={8}>
            <ShellUiMark size={22} />
            <Text fontSize={18} fontWeight="700">
              Pasar Scan
            </Text>
          </XStack>
          <ClusterUiSelect />
        </XStack>

        {showInput ? (
          <YStack gap={12}>
            <Text fontSize={24} fontWeight="700">
              Token inspection
            </Text>
            <Text color="color-10">
              Paste a Solana mint. Get a verdict before you buy, then seal the check on-chain.
            </Text>
            <Input
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setAddress}
              onSubmitEditing={() => void handleScan()}
              placeholder="Solana mint address"
              returnKeyType="go"
              value={address}
            />
            <Button disabled={!address.trim() || pending} onPress={() => void handleScan()}>
              {pending ? 'Inspecting…' : 'Scan token'}
            </Button>
            {error ? (
              <Card backgroundColor="red-200" borderColor="red-700" borderWidth={1} gap={8} p={12}>
                <Text color="red-900" fontWeight="600">
                  Scan failed
                </Text>
                <Text color="red-900" fontSize={12}>
                  {error}
                </Text>
                <Button backgroundColor="transparent" onPress={() => void handleScan()}>
                  <Text color="red-900">Try again</Text>
                </Button>
              </Card>
            ) : null}
          </YStack>
        ) : (
          <XStack
            accessibilityHint="Expands the mint input for a new scan."
            accessibilityLabel="Inspect another mint"
            accessibilityRole="button"
            items="center"
            borderColor="border-color"
            rounded={8}
            borderWidth={1}
            gap={12}
            onPress={() => {
              setEditing(true)
              setError(null)
            }}
            p={12}
          >
            <YStack flex={1} gap={4}>
              <Text color="color-10" fontSize={11}>
                Last scanned
              </Text>
              <Text style={{ fontFamily: 'monospace' }} fontSize={12}>
                {shortAddress(address, 6)}
              </Text>
            </YStack>
            <Text color="blue-100" fontSize={12} fontWeight="600">
              Inspect another
            </Text>
          </XStack>
        )}

        {check && evidence && verdict ? (
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.duration(220)}>
            <Card borderColor={verdict.border} borderWidth={1} gap={16} p={16}>
              <XStack items="center" gap={12}>
                <Avatar circular size={40}>
                  {evidence.image_url ? <Avatar.Image src={evidence.image_url} /> : null}
                  <Avatar.Fallback delay={200}>
                    <Text>{name.slice(0, 2).toUpperCase()}</Text>
                  </Avatar.Fallback>
                </Avatar>
                <YStack flex={1} gap={4}>
                  <Text fontSize={16} fontWeight="600">
                    {name}
                  </Text>
                  <Text color="color-10" style={{ fontFamily: 'monospace' }} fontSize={11}>
                    {shortAddress(evidence.address, 5)}
                  </Text>
                </YStack>
                <XStack
                  backgroundColor={verdict.bg}
                  borderColor={verdict.border}
                  rounded={6}
                  borderWidth={1}
                  px={8}
                  py={4}
                >
                  <Text color={verdict.text} fontSize={12} fontWeight="600">
                    {verdict.label}
                  </Text>
                </XStack>
              </XStack>

              <YStack gap={8}>
                <Text fontWeight="600">Reasons</Text>
                {check.reasons.length ? (
                  check.reasons.map((reason) => (
                    <XStack gap={8} key={reason}>
                      <Text color={verdict.text}>•</Text>
                      <Text color="color-11" flex={1}>
                        {reason}
                      </Text>
                    </XStack>
                  ))
                ) : (
                  <Text color="color-10">No flags in the available facts.</Text>
                )}
              </YStack>

              {passed.length > 0 ? (
                <>
                  <Separator />
                  <YStack gap={8}>
                    <Text fontWeight="600">Passed checks</Text>
                    {passed.map((item) => (
                      <XStack gap={8} key={item}>
                        <Text color={verdict.text}>•</Text>
                        <Text color="color-11" flex={1}>
                          {item}
                        </Text>
                      </XStack>
                    ))}
                  </YStack>
                </>
              ) : null}

              <Separator />

              <XStack flexWrap="wrap" gap={16}>
                {facts.map((fact) => (
                  <YStack gap={4} key={fact.label} minW={100}>
                    <Text color="color-10" fontSize={11}>
                      {fact.label}
                    </Text>
                    <Text style={{ fontFamily: 'monospace' }} fontSize={12}>
                      {fact.value}
                    </Text>
                  </YStack>
                ))}
              </XStack>

              <Separator />

              <YStack gap={4}>
                <Text color="color-10" fontSize={11}>
                  Evidence
                </Text>
                <Text color="color-10" style={{ fontFamily: 'monospace' }} fontSize={11} numberOfLines={1}>
                  {check.evidence_hash}
                </Text>
                <Text color="color-10" fontSize={11}>
                  Data by Coingecko API. Verdicts and scores are ThePasar&apos;s, not Coingecko&apos;s.
                </Text>
              </YStack>

              {sealError ? (
                <Text accessibilityLiveRegion="polite" color="red-900">
                  {sealError}
                </Text>
              ) : null}

              {account ? (
                <Button disabled={isSealing} onPress={() => void handleSeal()}>
                  {isSealing ? 'Sealing…' : 'Seal check on Solana'}
                </Button>
              ) : (
                <YStack gap={8}>
                  <Text color="color-10" fontSize={12}>
                    Connect a wallet to seal this check.
                  </Text>
                  <WalletUiConnectButton connect={connect}>Connect wallet</WalletUiConnectButton>
                </YStack>
              )}

              {signature && sealedUrl ? <SealedStamp explorerUrl={sealedUrl} signature={signature} /> : null}
            </Card>
          </Animated.View>
        ) : null}

        <YStack gap={8}>
          <Text fontWeight="600">Recent checks</Text>
          {recent.length ? (
            recent.map((item) => {
              const itemVerdict = verdictColors[item.verdict]
              return (
                <XStack
                  accessibilityHint="Shows this saved check again."
                  accessibilityLabel={`${item.evidence.symbol ?? item.evidence.name ?? 'Token'} ${itemVerdict.label}`}
                  accessibilityRole="button"
                  items="center"
                  borderColor="border-color"
                  borderBottomWidth={1}
                  gap={12}
                  justify="space-between"
                  key={item.evidence_hash}
                  onPress={() => openRecent(item)}
                  py={12}
                >
                  <YStack flex={1} gap={4}>
                    <Text fontWeight="600" numberOfLines={1}>
                      {item.evidence.symbol ?? item.evidence.name ?? 'Token'}
                    </Text>
                    <Text color="color-10" style={{ fontFamily: 'monospace' }} fontSize={11}>
                      {shortAddress(item.evidence.address, 4)}
                    </Text>
                  </YStack>
                  <XStack items="center" gap={8}>
                    <XStack
                      backgroundColor={itemVerdict.bg}
                      borderColor={itemVerdict.border}
                      borderWidth={1}
                      rounded={6}
                      px={8}
                      py={2}
                    >
                      <Text color={itemVerdict.text} fontSize={11} fontWeight="600">
                        {itemVerdict.label}
                      </Text>
                    </XStack>
                    <Text color="color-10" fontSize={11}>
                      {formatObservedAt(item.evidence.observed_at)}
                    </Text>
                  </XStack>
                </XStack>
              )
            })
          ) : (
            <Text color="color-10">No checks yet. Paste a mint to start.</Text>
          )}
        </YStack>
      </YStack>
    </ScrollView>
  )
}
