// viem 2.x imports @noble/hashes 1.x subpaths (`ripemd160`, `sha256`, `sha3`),
// but the workspace hoists @noble/hashes 2.x for @solana-mobile (whose code
// needs 2.x-only modules such as `sha2.js` and `legacy.js`). Metro redirects
// viem's legacy subpath imports here so both majors can coexist.
const legacy = require('@noble/hashes/legacy.js')
const sha2 = require('@noble/hashes/sha2.js')
const sha3 = require('@noble/hashes/sha3.js')

module.exports = {
  ripemd160: legacy.ripemd160,
  sha256: sha2.sha256,
  sha3_256: sha2.sha256,
  keccak_256: sha3.keccak_256,
}
