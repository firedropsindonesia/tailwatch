// Web stub for @wallet-ui/react-native-kit (native wallet client).
module.exports = {
  createSolanaDevnet: (opts) => ({ id: 'solana:devnet', url: opts && opts.url }),
  createDefaultClient: () => ({ rpc: { getLatestBlockhash: () => ({ send: async () => ({ value: { blockhash: '', lastValidBlockHeight: 0n } }) }) } }),
}
