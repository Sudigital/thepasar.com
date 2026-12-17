const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const config = getDefaultConfig(__dirname)

// jose ships a Node ESM build that imports `zlib`; prefer its browser build so
// Privy's dependency graph bundles under React Native.
config.resolver.unstable_conditionNames = ['browser', 'react-native', 'import', 'require', 'default']

const NOBLE_LEGACY_SHIM = path.join(__dirname, 'src', 'lib', 'noble-hashes-compat.js')
const NOBLE_LEGACY_SUBPATHS = new Set(['ripemd160', 'sha256', 'sha3'])

// @noble/hashes 2.x moved the 1.x subpaths (`ripemd160`, `sha256`, `sha3`)
// into `legacy.js`/`sha2.js`/`sha3.js`. viem, ox and their copies declare
// @noble/hashes 1.x but resolve the hoisted 2.x, so any import of those
// subpaths is routed to the shim; nothing else is affected.
const upstreamResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('@noble/hashes/') && NOBLE_LEGACY_SUBPATHS.has(moduleName.slice('@noble/hashes/'.length))) {
    return { type: 'sourceFile', filePath: NOBLE_LEGACY_SHIM }
  }
  return (upstreamResolveRequest ?? context.resolveRequest)(context, moduleName, platform)
}

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

module.exports = config
