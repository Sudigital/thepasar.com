import { expect, test } from 'bun:test'

import { encodeSiwsSignature, siwsChainForCluster } from './siws.ts'

test('the SIWS chain follows the active cluster', () => {
  expect(siwsChainForCluster('solana:mainnet')).toBe('solana:mainnet')
  expect(siwsChainForCluster('solana:testnet')).toBe('solana:testnet')
  expect(siwsChainForCluster('solana:devnet')).toBe('solana:devnet')
  expect(siwsChainForCluster('solana:localnet')).toBe('solana:devnet')
})

test('the signature is encoded as base58', () => {
  expect(encodeSiwsSignature(new Uint8Array([0]))).toBe('1')
  expect(encodeSiwsSignature(new Uint8Array([0, 0]))).toBe('11')
})

test('an empty signature is rejected before it reaches Privy', () => {
  expect(() => encodeSiwsSignature(null)).toThrow('no signature')
  expect(() => encodeSiwsSignature(new Uint8Array())).toThrow('no signature')
})
