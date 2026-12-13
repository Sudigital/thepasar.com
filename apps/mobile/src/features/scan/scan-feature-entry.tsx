import type { Account } from '@wallet-ui/react-native-kit'
import { getExplorerUrl, useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Linking from 'expo-linking'
import { Button } from 'heroui-native/button'
import { useState } from 'react'
import { Text, TextInput, View } from 'react-native'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import {
  formatCompactUsd,
  formatPercent,
  formatUsd,
  memoPayload,
  scanToken,
  shortAddress,
  type SafetyCheck,
  type SafetyVerdict,
} from '@/features/scan/data-access/scan-client'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useWalletSignAndSendTransaction } from '@/features/wallet/data-access/use-wallet-sign-and-send-transaction'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'

const VERDICT: Record<SafetyVerdict, { label: string; color: string }> = {
  looks_ok: { label: 'Looks OK', color: 'text-emerald-500' },
  caution: { label: 'Caution', color: 'text-amber-500' },
  avoid: { label: 'Avoid', color: 'text-rose-500' },
  unknown: { label: 'Unknown', color: 'text-zinc-400' },
}

export function ScanFeatureEntry() {
  const wallet = useMobileWallet()
  const { client, cluster } = useAppCluster()
  const { account, connect } = wallet
  const [address, setAddress] = useState('')
  const [check, setCheck] = useState<SafetyCheck | null>(null)
  const [recent, setRecent] = useState<SafetyCheck[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signature, setSignature] = useState<string | null>(null)

  const { isPending: isSealing, mutateAsync: seal } = useWalletSignAndSendTransaction({
    account: account as Account,
    client,
    getTransactionSigner: wallet.getTransactionSigner,
  })

  async function handleScan() {
    const value = address.trim()
    if (!value) return
    setPending(true)
    setError(null)
    setSignature(null)
    try {
      const result = await scanToken(value)
      setCheck(result)
      setRecent((previous) => [result, ...previous].slice(0, 5))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Scan failed.')
    } finally {
      setPending(false)
    }
  }

  async function handleSeal() {
    if (!check || !account) return
    setError(null)
    try {
      setSignature(await seal(memoPayload(check)))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Memo signing failed.')
    }
  }

  const evidence = check?.evidence
  const verdict = check ? VERDICT[check.verdict] : null

  return (
    <ShellUiPage>
      <View className="gap-6">
        <View className="gap-2">
          <Text className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50">Pasar Scan</Text>
          <Text className="text-sm text-zinc-500 dark:text-zinc-400">
            Paste a Solana mint. Read the facts before you buy, then seal the check on-chain.
          </Text>
        </View>

        <View className="gap-3">
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            className="rounded-xl border border-zinc-200 bg-white px-4 py-4 font-mono text-sm text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            onChangeText={setAddress}
            placeholder="Solana mint address"
            placeholderTextColor="#71717a"
            value={address}
          />
          <Button isDisabled={pending} onPress={() => void handleScan()} size="lg">
            <Button.Label>{pending ? 'Checking...' : 'Check token'}</Button.Label>
          </Button>
          {error ? <Text className="text-sm text-rose-500">{error}</Text> : null}
        </View>

        {account ? (
          <Text className="text-xs text-zinc-500">Wallet {shortAddress(account.address, 5)}</Text>
        ) : (
          <WalletUiConnectButton connect={connect} size="md">
            Connect wallet to seal checks
          </WalletUiConnectButton>
        )}

        {check && evidence && verdict ? (
          <View className="gap-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <View className="flex-row items-start justify-between gap-3">
              <View>
                <Text className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  {evidence.name ?? evidence.symbol ?? 'Token'}
                </Text>
                <Text className="font-mono text-xs text-zinc-500">{shortAddress(evidence.address, 5)}</Text>
              </View>
              <Text className={`text-2xl font-bold ${verdict.color}`}>{verdict.label}</Text>
            </View>

            {check.reasons.length > 0 ? (
              <View className="gap-1">
                {check.reasons.map((reason) => (
                  <Text className="text-sm text-zinc-600 dark:text-zinc-300" key={reason}>
                    {reason}
                  </Text>
                ))}
              </View>
            ) : (
              <Text className="text-sm text-zinc-500">No flags in the available facts.</Text>
            )}

            <View className="flex-row flex-wrap gap-x-6 gap-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <Metric label="Price" value={formatUsd(evidence.price_usd)} />
              <Metric label="24h" value={formatPercent(evidence.change_24h)} />
              <Metric label="Liquidity" value={formatCompactUsd(evidence.liquidity_usd)} />
              <Metric label="Top 10" value={formatPercent(evidence.top10_holder_pct)} />
              <Metric label="GT score" value={evidence.gt_score?.toFixed(1) ?? 'n/a'} />
            </View>

            <View className="gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <Text className="font-mono text-[10px] text-zinc-500">
                evidence {check.evidence_hash.slice(0, 12)}...
              </Text>
              <Text className="text-[10px] text-zinc-500">
                Data by Coingecko API. Verdicts and scores are ThePasar&apos;s, not Coingecko&apos;s.
              </Text>
            </View>

            {account && check.evidence_hash ? (
              <Button isDisabled={isSealing} onPress={() => void handleSeal()} variant="outline">
                <Button.Label>{isSealing ? 'Sealing...' : 'Seal this check on Solana'}</Button.Label>
              </Button>
            ) : null}
            {signature ? (
              <View className="gap-2">
                <Text className="font-mono text-xs text-emerald-500">Sealed: {shortAddress(signature, 6)}</Text>
                <Button
                  onPress={() =>
                    void Linking.openURL(
                      getExplorerUrl({
                        network: { id: cluster.id, url: cluster.url },
                        path: `/tx/${signature}`,
                        provider: 'solana',
                      }),
                    )
                  }
                  variant="outline"
                >
                  <Button.Label>Open in Solana Explorer</Button.Label>
                </Button>
              </View>
            ) : null}
          </View>
        ) : null}

        {recent.length > 0 ? (
          <View className="gap-2">
            <Text className="text-xs font-medium uppercase tracking-wide text-zinc-500">Recent checks</Text>
            {recent.map((item, index) => (
              <Text className="text-sm text-zinc-600 dark:text-zinc-300" key={`${item.evidence_hash}-${index}`}>
                {shortAddress(item.evidence.address, 5)} · {VERDICT[item.verdict].label}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </ShellUiPage>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</Text>
      <Text className="font-mono text-sm text-zinc-900 dark:text-zinc-50">{value}</Text>
    </View>
  )
}
