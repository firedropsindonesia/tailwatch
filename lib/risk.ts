import type { TokenReport } from './coingecko'

export interface RiskSignal { label: string; detail: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }
export interface RiskVerdict { score: number; headline: string; signals: RiskSignal[] }

/** Explainable 0-100 long-tail risk score. Missing data lowers confidence. */
export function scoreToken(r: TokenReport): RiskVerdict {
  const signals: RiskSignal[] = []
  let score = 50
  const liq = r.topPoolLiquidityUsd
  if (liq == null) { score -= 15; signals.push({ label: 'Liquidity unknown', detail: 'No top-pool reserve reported yet.', tone: 'bad' }) }
  else if (liq >= 500_000) { score += 22; signals.push({ label: 'Deep liquidity', detail: `$${fmt(liq)} in the deepest pool — exits are realistic.`, tone: 'good' }) }
  else if (liq >= 50_000) { score += 10; signals.push({ label: 'Moderate liquidity', detail: `$${fmt(liq)} in the deepest pool. Size entries carefully.`, tone: 'warn' }) }
  else if (liq >= 5_000) { score -= 8; signals.push({ label: 'Thin liquidity', detail: `Only $${fmt(liq)} in the deepest pool — slippage will hurt.`, tone: 'warn' }) }
  else { score -= 22; signals.push({ label: 'Very thin liquidity', detail: `Only $${fmt(liq)} in the deepest pool. A small sell can crash the price.`, tone: 'bad' }) }

  const established = (liq ?? 0) >= 5_000_000 && (r.marketCapUsd ?? 0) >= 100_000_000
  if (liq && r.fdvUsd && !established) {
    const ratio = r.fdvUsd / liq
    if (ratio > 100) { score -= 14; signals.push({ label: 'FDV dwarfs liquidity', detail: `FDV is ${ratio.toFixed(0)}× the deepest pool. Valuation is mostly air.`, tone: 'bad' }) }
    else if (ratio > 20) { score -= 6; signals.push({ label: 'FDV well above liquidity', detail: `FDV is ${ratio.toFixed(0)}× the deepest pool.`, tone: 'warn' }) }
    else { score += 6; signals.push({ label: 'FDV backed by liquidity', detail: `FDV is ${ratio.toFixed(1)}× the deepest pool.`, tone: 'good' }) }
  }
  if (liq && r.volume24hUsd != null) {
    const t = r.volume24hUsd / liq
    if (t >= 0.5 && t <= 5) { score += 10; signals.push({ label: 'Healthy turnover', detail: `24h volume is ${t.toFixed(1)}× pool liquidity — real trading, not a ghost pool.`, tone: 'good' }) }
    else if (t > 10 && !established) { score -= 8; signals.push({ label: 'Frenzy turnover', detail: `24h volume is ${t.toFixed(0)}× liquidity — churn/speculation, expect whipsaws.`, tone: 'warn' }) }
    else if (t < 0.05) { score -= 8; signals.push({ label: 'Quiet pool', detail: 'Almost no 24h volume versus liquidity. Hard to exit quickly.', tone: 'warn' }) }
  }
  const chg = r.priceChange24hPct
  if (chg != null) {
    if (Math.abs(chg) >= 50) { score -= 10; signals.push({ label: 'Violent 24h move', detail: `${chg > 0 ? '+' : ''}${chg.toFixed(1)}% in 24h. Chasing this is gambling, not investing.`, tone: 'bad' }) }
    else if (Math.abs(chg) >= 20) { score -= 4; signals.push({ label: 'Sharp 24h move', detail: `${chg > 0 ? '+' : ''}${chg.toFixed(1)}% in 24h.`, tone: 'warn' }) }
    else { score += 4; signals.push({ label: 'Calm 24h', detail: `${chg > 0 ? '+' : ''}${chg.toFixed(1)}% in 24h.`, tone: 'good' }) }
  }
  if (r.buys24h != null && r.sells24h != null && r.buys24h + r.sells24h >= 50) {
    const sellShare = r.sells24h / (r.buys24h + r.sells24h)
    if (sellShare > 0.65) { score -= 6; signals.push({ label: 'Sellers dominate', detail: `${Math.round(sellShare * 100)}% of 24h pool trades are sells.`, tone: 'warn' }) }
    else if (sellShare < 0.4) { score += 4; signals.push({ label: 'Buyers active', detail: `${Math.round((1 - sellShare) * 100)}% of 24h pool trades are buys.`, tone: 'good' }) }
  }
  if (r.mintAuthorityActive === true) { score -= 12; signals.push({ label: 'Mint authority NOT revoked', detail: 'Someone can still mint new supply and dilute you. Classic rug lever.', tone: 'bad' }) }
  if (r.freezeAuthorityActive === true) { score -= 10; signals.push({ label: 'Freeze authority NOT revoked', detail: 'Someone can freeze token accounts — you may be unable to sell.', tone: 'bad' }) }
  if (r.mintAuthorityActive === false && r.freezeAuthorityActive === false) { score += 6; signals.push({ label: 'Mint + freeze revoked', detail: 'Verified on Solana mainnet: supply cannot be inflated and accounts cannot be frozen.', tone: 'good' }) }
  else if (r.mintAuthorityActive == null && r.freezeAuthorityActive == null) { signals.push({ label: 'Authorities unverified', detail: 'Solana RPC did not answer; treat mint/freeze status as unknown, not safe.', tone: 'neutral' }) }
  if (established) { score += 8; signals.push({ label: 'Established market', detail: 'Deep absolute liquidity and nine-figure market cap — ratio heuristics are capped for majors.', tone: 'good' }) }
  score = Math.max(0, Math.min(100, Math.round(score)))
  const headline = score >= 75 ? 'Looks tradeable — still do your own research'
    : score >= 55 ? 'Proceed with small size only'
    : score >= 35 ? 'High risk — most people should skip'
    : 'Danger zone — skip unless you can lose it all'
  return { score, headline, signals }
}

export function fmt(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return n.toFixed(n < 1 ? 4 : 0)
}
export function fmtPrice(n: number | null): string {
  if (n == null) return '—'
  if (n >= 1) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  if (n >= 0.01) return `$${n.toFixed(4)}`
  return `$${n.toPrecision(3)}`
}
