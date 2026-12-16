const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const config = getDefaultConfig(__dirname)

// jose ships a Node ESM build that imports `zlib`; prefer its browser build so
// Privy's dependency graph bundles under React Native.
config.resolver.unstable_conditionNames = [
  'browser',
  'react-native',
  'import',
  'require',
  'default',
]

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

module.exports = config
