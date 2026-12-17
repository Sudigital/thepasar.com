import { useLoginWithSiws } from '@privy-io/expo'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useCallback, useState } from 'react'

import { siwsChainForCluster, encodeSiwsSignature } from '@/features/auth/data-access/siws'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { formatError } from '@/features/wallet/util/format-error'
import { APP_DOMAIN, APP_URI } from '@/lib/privy'

/**
 * Signs Privy's SIWS message with the Mobile Wallet Adapter wallet and exchanges
 * it for a Privy session. The worker already verifies that session's token.
 */
export function useWalletSignIn() {
  const { account, connect, signMessages } = useMobileWallet()
  const { cluster } = useAppCluster()
  const { generateMessage, login } = useLoginWithSiws()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signIn = useCallback(async () => {
    setPending(true)
    setError(null)

    try {
      const walletAccount = account ?? (await connect())
      const { message } = await generateMessage({
        wallet: { address: walletAccount.address.toString() },
        from: { domain: APP_DOMAIN, uri: APP_URI },
        chain: siwsChainForCluster(cluster.id),
      })
      const signature = await signMessages(new TextEncoder().encode(message))
      await login({ signature: encodeSiwsSignature(signature), message })

      return true
    } catch (cause) {
      setError(formatError(cause))
      return false
    } finally {
      setPending(false)
    }
  }, [account, cluster.id, connect, generateMessage, login, signMessages])

  return { account, error, pending, signIn }
}
