/**
 * CoinGecko data layer for TailWatch.
 * With EXPO_PUBLIC_COINGECKO_API_KEY (free Analyst key for Long Tail) every
 * call goes to pro-api.coingecko.com with x-cg-pro-api-key. Without a key the
 * app runs in clearly-labelled demo mode against GeckoTerminal's public API
 * (CoinGecko's onchain product, same /networks/... shape). Never commit a key.
 */
export type DataSource = 'coingecko-pro' | 'geckoterminal-demo'

export interface TokenReport {
  address: string; name: string; symbol: string; imageUrl?: string
  priceUsd: number | null; fdvUsd: number | null; marketCapUsd: number | null
  volume24hUsd: number | null; priceChange24hPct: number | null
  topPoolLiquidityUsd: number | null; topPoolName?: string; topPoolDex?: string
  buys24h: number | null; sells24h: number | null
  /** true = authority still held by someone (can mint/freeze), false = revoked, null = unknown */
  mintAuthorityActive: boolean | null; freezeAuthorityActive: boolean | null
  source: DataSource; fetchedAt: number
}

export interface TrendingPool {
  poolAddress: string; name: string; baseTokenAddress?: string
  priceUsd: number | null; liquidityUsd: number | null
  volume24hUsd: number | null; priceChange24hPct: number | null
}

const API_KEY = process.env.EXPO_PUBLIC_COINGECKO_API_KEY?.trim()
export const dataSource: DataSource = API_KEY ? 'coingecko-pro' : 'geckoterminal-demo'
const baseUrl = () => (API_KEY ? 'https://pro-api.coingecko.com/api/v3/onchain' : 'https://api.geckoterminal.com/api/v2')
const headers = (): Record<string, string> => {
  const h: Record<string, string> = { accept: 'application/json' }
  if (API_KEY) h['x-cg-pro-api-key'] = API_KEY
  return h
}
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : null
}

async function getJson(path: string): Promise<any> {
  const res = await fetch(`${baseUrl()}${path}`, { headers: headers() })
  if (!res.ok) throw new Error(res.status === 404
    ? 'Token not indexed yet. New tokens can take a few minutes to appear.'
    : `Data request failed (${res.status}). Check connection and try again.`)
  return res.json()
}

/** Extract a Solana mint from raw text or a Solana Pay / explorer URL (QR payloads). */
export function extractSolanaAddress(input: string): string | null {
  const match = input.trim().match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)
  return match && match[0].length >= 32 && match[0].length <= 44 ? match[0] : null
}

/** Mint/freeze authority straight from Solana mainnet RPC (free, no key). Fail-soft: null = unknown. */
export async function fetchMintAuthorities(address: string): Promise<{ mint: boolean | null; freeze: boolean | null }> {
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000)
    const res = await fetch('https://api.mainnet-beta.solana.com', {
      method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [address, { encoding: 'jsonParsed' }] }),
    }).finally(() => clearTimeout(t))
    if (!res.ok) return { mint: null, freeze: null }
    const info = (await res.json())?.result?.value?.data?.parsed?.info
    if (!info) return { mint: null, freeze: null }
    return { mint: info.mintAuthority != null, freeze: info.freezeAuthority != null }
  } catch { return { mint: null, freeze: null } }
}

export async function fetchTokenReport(address: string): Promise<TokenReport> {
  const [json, authorities] = await Promise.all([
    getJson(`/networks/solana/tokens/${address}?include=top_pools`),
    fetchMintAuthorities(address),
  ])
  const attrs = json?.data?.attributes ?? {}
  const pools: any[] = Array.isArray(json?.included) ? json.included : []
  const topPoolRaw = [...pools].sort((a, b) => (num(b?.attributes?.reserve_in_usd) ?? 0) - (num(a?.attributes?.reserve_in_usd) ?? 0))[0]
  const topPool = topPoolRaw?.attributes ?? {}
  return {
    address, name: attrs.name ?? 'Unknown token', symbol: attrs.symbol ?? '???',
    imageUrl: attrs.image_url ?? undefined, priceUsd: num(attrs.price_usd),
    fdvUsd: num(attrs.fdv_usd), marketCapUsd: num(attrs.market_cap_usd),
    volume24hUsd: num(attrs.volume_usd?.h24), priceChange24hPct: num(attrs.price_change_percentage?.h24),
    topPoolLiquidityUsd: num(topPool?.reserve_in_usd), topPoolName: topPool?.name,
    topPoolDex: topPoolRaw?.relationships?.dex?.data?.id,
    buys24h: num(topPool?.transactions?.h24?.buys), sells24h: num(topPool?.transactions?.h24?.sells),
    mintAuthorityActive: authorities.mint, freezeAuthorityActive: authorities.freeze,
    source: dataSource, fetchedAt: Date.now(),
  }
}

export async function fetchTrendingSolanaPools(limit = 8): Promise<TrendingPool[]> {
  const json = await getJson('/networks/solana/trending_pools?include=base_token')
  const included = new Map<string, any>((json?.included ?? []).map((i: any) => [i.id, i]))
  const rows: any[] = Array.isArray(json?.data) ? json.data : []
  return rows.slice(0, limit).map((row) => {
    const a = row?.attributes ?? {}
    const baseId = row?.relationships?.base_token?.data?.id
    const base = baseId ? included.get(baseId) : undefined
    return {
      poolAddress: a.address ?? row.id, name: a.name ?? 'Unknown pool',
      baseTokenAddress: base?.attributes?.address, priceUsd: num(a.base_token_price_usd),
      liquidityUsd: num(a.reserve_in_usd), volume24hUsd: num(a.volume_usd?.h24),
      priceChange24hPct: num(a.price_change_percentage?.h24),
    }
  })
}

export async function fetchUsdIdrRate(): Promise<number | null> {
  if (!API_KEY) return null // demo mode shows USD only rather than inventing a rate
  try {
    const res = await fetch('https://pro-api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=idr', { headers: headers() })
    return res.ok ? num((await res.json())?.tether?.idr) : null
  } catch { return null }
}

export const SAMPLE_TOKENS = [
  { label: 'SOL (wrapped)', address: 'So11111111111111111111111111111111111111112' },
  { label: 'JUP', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'BONK', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
] as const
