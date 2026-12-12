import { describe, expect, it } from 'vitest'
import { extractSolanaAddress, type TokenReport } from './coingecko'
import { scoreToken } from './risk'

const base: TokenReport = {
  address: 'So11111111111111111111111111111111111111112', name: 'Wrapped SOL', symbol: 'SOL',
  priceUsd: 150, fdvUsd: 80_000_000_000, marketCapUsd: 75_000_000_000, volume24hUsd: 900_000_000,
  priceChange24hPct: 2, topPoolLiquidityUsd: 40_000_000, buys24h: 5000, sells24h: 4800,
  mintAuthorityActive: false, freezeAuthorityActive: false,
  source: 'geckoterminal-demo', fetchedAt: 0,
}
describe('scoreToken', () => {
  it('scores a deep, calm token high', () => { expect(scoreToken(base).score).toBeGreaterThanOrEqual(70) })
  it('scores a thin, violent token low', () => {
    const v = scoreToken({ ...base, topPoolLiquidityUsd: 800, fdvUsd: 5_000_000, volume24hUsd: 60_000, priceChange24hPct: -82, buys24h: 40, sells24h: 300 })
    expect(v.score).toBeLessThan(35)
    expect(v.signals.some((s) => s.tone === 'bad')).toBe(true)
  })
  it('penalises live mint/freeze authority hard', () => {
    const v = scoreToken({ ...base, mintAuthorityActive: true, freezeAuthorityActive: true })
    expect(v.score).toBeLessThanOrEqual(scoreToken(base).score - 20)
    expect(v.signals.some((s) => s.label.includes('Mint authority'))).toBe(true)
  })
  it('penalises unknown liquidity', () => {
    expect(scoreToken({ ...base, topPoolLiquidityUsd: null }).score).toBeLessThan(scoreToken(base).score)
  })
})
describe('extractSolanaAddress', () => {
  it('extracts mint from Solana Pay URL', () => {
    expect(extractSolanaAddress('solana:JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN?amount=1')).toBe('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')
  })
  it('rejects junk', () => { expect(extractSolanaAddress('hello world')).toBeNull() })
})
