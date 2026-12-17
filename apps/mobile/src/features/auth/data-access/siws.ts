export type SiwsChain = 'solana:mainnet' | 'solana:devnet' | 'solana:testnet'

/**
 * Wallets reject a SIWS message whose chain differs from the cluster they are
 * connected to, so the message follows the app's active cluster. Localnet has
 * no SIWS chain of its own; devnet keeps the message signable.
 */
export function siwsChainForCluster(clusterId: string): SiwsChain {
  if (clusterId === 'solana:mainnet') return 'solana:mainnet'
  if (clusterId === 'solana:testnet') return 'solana:testnet'
  return 'solana:devnet'
}

/** Privy expects the wallet signature as base64 (`Buffer.from(bytes).toString('base64')`). */
export function encodeSiwsSignature(signature: Uint8Array | null | undefined): string {
  if (!signature || signature.length === 0) {
    throw new Error('The wallet returned no signature. Try signing in again.')
  }

  return Buffer.from(signature).toString('base64')
}
