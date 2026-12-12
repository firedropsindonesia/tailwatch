const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname)

// Cache transforms per project; the machine-wide Metro cache can serve stale transforms from other projects.
config.cacheStores = ({ FileStore }) => [
  new FileStore({ root: path.join(__dirname, 'node_modules', '.cache', 'metro') }),
]

// Web demo stubs for Android-native modules (camera, notifications, MWA).
// Native builds are untouched; web renders the same UI with honest limits.
const WEB_STUBS = {
  'expo-camera': 'stubs/expo-camera.js',
  'expo-notifications': 'stubs/expo-notifications.js',
  '@solana-mobile/seeker-connect-react-native': 'stubs/seeker-connect.js',
  '@wallet-ui/react-native-kit': 'stubs/wallet-ui.js',
  'react-native-quick-crypto': 'stubs/quick-crypto.js',
}
const originalResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_STUBS[moduleName]) {
    return { type: 'sourceFile', filePath: path.join(__dirname, WEB_STUBS[moduleName]) }
  }
  if (originalResolveRequest) return originalResolveRequest(context, moduleName, platform)
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config
