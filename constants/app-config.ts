import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaDevnet, SolanaCluster } from '@wallet-ui/react-native-kit'
export class AppConfig {
  static cluster: SolanaCluster = createSolanaDevnet({ url: 'https://api.devnet.solana.com' })
  static identity: DappIdentity = { name: 'TailWatch', uri: 'https://github.com/firedropsindonesia/tailwatch' }
}
