import AsyncStorage from '@react-native-async-storage/async-storage'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { SAMPLE_TOKENS, dataSource, extractSolanaAddress, fetchTokenReport, fetchTrendingSolanaPools, fetchUsdIdrRate, type TokenReport, type TrendingPool } from '@/lib/coingecko'
import { fmt, fmtPrice, scoreToken } from '@/lib/risk'

type Tab = 'check' | 'trending' | 'watch' | 'wallet'
interface WatchItem { address: string; symbol: string; name: string; addedPriceUsd: number | null; alertPct: number | null; alertedAt?: number }
const WATCH_KEY = 'tailwatch.watchlist.v1'
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) })

export default function HomeScreen() {
  const wallet = useSeekerWallet()
  const [tab, setTab] = useState<Tab>('check')
  const [input, setInput] = useState('')
  const [report, setReport] = useState<TokenReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [trending, setTrending] = useState<TrendingPool[]>([])
  const [trendingState, setTrendingState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [watch, setWatch] = useState<WatchItem[]>([])
  const [livePrices, setLivePrices] = useState<Record<string, number | null>>({})
  const [idrRate, setIdrRate] = useState<number | null>(null)
  const [scanning, setScanning] = useState(false)
  const [walletMsg, setWalletMsg] = useState<string | null>(null)
  const [permission, requestPermission] = useCameraPermissions()
  const watchRef = useRef<WatchItem[]>([]); watchRef.current = watch

  useEffect(() => {
    // Deep links: tailwatch://?tab=trending or web /?check=<mint> (shareable verdicts)
    try {
      const q = new URLSearchParams((globalThis as any).location?.search ?? '')
      const t = q.get('tab'); if (t === 'trending' || t === 'watch' || t === 'wallet' || t === 'check') setTab(t)
      const c = q.get('check'); if (c) { setInput(c); check(c) }
    } catch {}
    AsyncStorage.getItem(WATCH_KEY).then((raw) => { if (raw) setWatch(JSON.parse(raw)) })
    fetchUsdIdrRate().then(setIdrRate)
    loadTrending()
  }, [])
  const loadTrending = useCallback(() => { setTrendingState('loading'); fetchTrendingSolanaPools().then((t) => { setTrending(t); setTrendingState('ready') }).catch(() => setTrendingState('error')) }, [])
  const persistWatch = useCallback((next: WatchItem[]) => { setWatch(next); AsyncStorage.setItem(WATCH_KEY, JSON.stringify(next)).catch(() => {}) }, [])
  const check = useCallback(async (raw: string) => {
    const address = extractSolanaAddress(raw)
    if (!address) { setError('That does not look like a Solana token address. Paste a mint address or scan its QR.'); return }
    setLoading(true); setError(null); setTab('check')
    try {
      const r = await fetchTokenReport(address); setReport(r)
      Haptics.notificationAsync(scoreToken(r).score >= 55 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {})
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Try again.') } finally { setLoading(false) }
  }, [])
  const refreshWatch = useCallback(async () => {
    const items = watchRef.current; if (!items.length) return
    const prices: Record<string, number | null> = {}; let changed = false; const next = [...items]
    for (let i = 0; i < next.length; i++) {
      try {
        const r = await fetchTokenReport(next[i].address); prices[next[i].address] = r.priceUsd
        const base = next[i].addedPriceUsd; const pct = next[i].alertPct
        if (base && r.priceUsd && pct && !next[i].alertedAt) {
          const move = ((r.priceUsd - base) / base) * 100
          if (Math.abs(move) >= pct) {
            next[i] = { ...next[i], alertedAt: Date.now() }; changed = true
            await Notifications.scheduleNotificationAsync({ content: { title: `${next[i].symbol} moved ${move >= 0 ? '+' : ''}${move.toFixed(1)}%`, body: `Now ${fmtPrice(r.priceUsd)} (alert was ±${pct}%). Open TailWatch to re-check liquidity before acting.` }, trigger: null }).catch(() => {})
          }
        }
      } catch { prices[next[i].address] = null }
    }
    setLivePrices(prices); if (changed) persistWatch(next)
  }, [persistWatch])
  useEffect(() => { if (tab === 'watch') refreshWatch(); const id = setInterval(refreshWatch, 60_000); return () => clearInterval(id) }, [tab, refreshWatch])
  const addToWatch = useCallback(async (alertPct: number | null) => {
    if (!report) return
    if (alertPct) await Notifications.requestPermissionsAsync().catch(() => {})
    persistWatch([{ address: report.address, symbol: report.symbol, name: report.name, addedPriceUsd: report.priceUsd, alertPct }, ...watchRef.current.filter((w) => w.address !== report.address)])
    setTab('watch')
  }, [report, persistWatch])

  const verdict = report ? scoreToken(report) : null
  const scoreColor = !verdict ? '#888' : verdict.score >= 75 ? '#2ecc71' : verdict.score >= 55 ? '#f1c40f' : verdict.score >= 35 ? '#e67e22' : '#e74c3c'
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}><Text style={styles.logo}>◉ TailWatch</Text><Text style={styles.badge}>{dataSource === 'coingecko-pro' ? 'CoinGecko API · live' : 'Demo data mode'}</Text></View>
      <Text style={styles.tagline}>Scan any Solana token. Know if it is safe to touch — in 5 seconds.</Text>
      <ScrollView contentContainerStyle={styles.body}>
        {tab === 'check' && (<View style={styles.stack}>
          <TextInput style={styles.input} placeholder="Paste a Solana token mint address…" placeholderTextColor="#7a8194" value={input} onChangeText={setInput} autoCapitalize="none" autoCorrect={false} />
          <View style={styles.row}>
            <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => check(input)}><Text style={styles.btnPrimaryText}>Check token</Text></Pressable>
            <Pressable style={styles.btn} onPress={async () => { if (!permission?.granted) await requestPermission(); setScanning(true) }}><Text style={styles.btnText}>⌗ Scan QR</Text></Pressable>
          </View>
          <View style={styles.row}>{SAMPLE_TOKENS.map((t) => (<Pressable key={t.address} style={styles.chip} onPress={() => { setInput(t.address); check(t.address) }}><Text style={styles.chipText}>Try {t.label}</Text></Pressable>))}</View>
          {!report && !loading && !error && <View style={styles.card}><Text style={styles.tokenName}>Before you ape, check the exit</Text><Text style={styles.muted}>Paste or scan a mint and TailWatch scores deepest-pool liquidity, FDV vs liquidity, turnover, 24h violence, buy/sell balance — plus mint & freeze authority verified on Solana mainnet. Try a sample above, or scan a QR someone shared in chat.</Text></View>}
          {loading && <View style={styles.card}><ActivityIndicator size="large" color="#8ef5c0" /><Text style={styles.muted}>Reading live pool data from CoinGecko + authorities from Solana…</Text></View>}
          {error && <View style={styles.card}><Text style={styles.tokenName}>Check failed</Text><Text style={styles.error}>{error}</Text>{input ? <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => check(input)}><Text style={styles.btnPrimaryText}>Retry check</Text></Pressable> : null}</View>}
          {report && verdict && (<View style={styles.card}>
            <View style={styles.rowBetween}>
              <View><Text style={styles.tokenName}>{report.symbol} · {report.name}</Text><Text style={styles.muted}>{report.address.slice(0, 6)}…{report.address.slice(-6)}</Text></View>
              <View style={[styles.scoreRing, { borderColor: scoreColor }]}><Text style={[styles.scoreNum, { color: scoreColor }]}>{verdict.score}</Text><Text style={styles.scoreLbl}>/100</Text></View>
            </View>
            <Text style={[styles.headline, { color: scoreColor }]}>{verdict.headline}</Text>
            <Text style={styles.price}>{fmtPrice(report.priceUsd)}{idrRate && report.priceUsd ? `  ≈ Rp${Math.round(report.priceUsd * idrRate).toLocaleString('id-ID')}` : ''}{report.priceChange24hPct != null ? `   ${report.priceChange24hPct >= 0 ? '▲' : '▼'} ${Math.abs(report.priceChange24hPct).toFixed(1)}% 24h` : ''}</Text>
            <View style={styles.grid}>
              <Stat label="Top pool liquidity" value={report.topPoolLiquidityUsd != null ? `$${fmt(report.topPoolLiquidityUsd)}` : '—'} />
              <Stat label="24h volume" value={report.volume24hUsd != null ? `$${fmt(report.volume24hUsd)}` : '—'} />
              <Stat label="FDV" value={report.fdvUsd != null ? `$${fmt(report.fdvUsd)}` : '—'} />
              <Stat label="Market cap" value={report.marketCapUsd != null ? `$${fmt(report.marketCapUsd)}` : '—'} />
              <Stat label="Buys / sells 24h" value={report.buys24h != null ? `${report.buys24h} / ${report.sells24h}` : '—'} />
              <Stat label="Deepest pool" value={report.topPoolName ?? '—'} />
              <Stat label="Mint authority" value={report.mintAuthorityActive == null ? 'unknown' : report.mintAuthorityActive ? '⚠ ACTIVE' : '✓ revoked'} />
              <Stat label="Freeze authority" value={report.freezeAuthorityActive == null ? 'unknown' : report.freezeAuthorityActive ? '⚠ ACTIVE' : '✓ revoked'} />
            </View>
            {verdict.signals.map((s) => (<View key={s.label} style={styles.signal}><Text>{s.tone === 'good' ? '🟢' : s.tone === 'warn' ? '🟡' : s.tone === 'bad' ? '🔴' : '⚪'}</Text><Text style={styles.signalText}><Text style={styles.signalLabel}>{s.label}. </Text>{s.detail}</Text></View>))}
            <View style={styles.row}>
              <Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => addToWatch(10)}><Text style={styles.btnPrimaryText}>Watch + alert ±10%</Text></Pressable>
              <Pressable style={styles.btn} onPress={() => Share.share({ message: `TailWatch check: ${report.symbol} scores ${verdict.score}/100 — ${verdict.headline}. Liquidity $${report.topPoolLiquidityUsd != null ? fmt(report.topPoolLiquidityUsd) : '?'}, 24h ${report.priceChange24hPct?.toFixed(1) ?? '?'}%. Data by CoinGecko API.` })}><Text style={styles.btnText}>Share verdict</Text></Pressable>
            </View>
            <Text style={styles.fine}>Score is an explainable heuristic from live pool data, not financial advice.</Text>
          </View>)}
        </View>)}
        {tab === 'trending' && (<View style={styles.stack}>
          <Text style={styles.section}>Trending Solana pools</Text><Text style={styles.muted}>Tap a pool to run the safety check on its token before you ape.</Text>
          {trending.map((p) => (<Pressable key={p.poolAddress} style={styles.card} onPress={() => p.baseTokenAddress && check(p.baseTokenAddress)}><Text style={styles.tokenName}>{p.name}</Text><Text style={styles.muted}>{fmtPrice(p.priceUsd)} · liq {p.liquidityUsd != null ? `$${fmt(p.liquidityUsd)}` : '—'} · vol {p.volume24hUsd != null ? `$${fmt(p.volume24hUsd)}` : '—'} · {p.priceChange24hPct != null ? `${p.priceChange24hPct >= 0 ? '+' : ''}${p.priceChange24hPct.toFixed(1)}% 24h` : ''}</Text></Pressable>))}
          {trendingState === 'loading' && <View style={styles.card}><ActivityIndicator color="#8ef5c0" /><Text style={styles.muted}>Loading trending Solana pools from CoinGecko…</Text></View>}
          {trendingState === 'error' && <View style={styles.card}><Text style={styles.tokenName}>Could not load trending pools</Text><Text style={styles.muted}>Network or rate limit. Your watchlist and token check still work.</Text><Pressable style={[styles.btn, styles.btnPrimary]} onPress={loadTrending}><Text style={styles.btnPrimaryText}>Retry</Text></Pressable></View>}
          {trendingState === 'ready' && !trending.length && <View style={styles.card}><Text style={styles.tokenName}>No trending pools right now</Text><Text style={styles.muted}>Check back in a few minutes, or paste a mint in Check.</Text></View>}
        </View>)}
        {tab === 'watch' && (<View style={styles.stack}>
          <Text style={styles.section}>Watchlist & alerts</Text><Text style={styles.muted}>Prices refresh every minute while the app is open; crossing your alert fires a local notification.</Text>
          {watch.map((w) => { const live = livePrices[w.address]; const move = w.addedPriceUsd && live ? ((live - w.addedPriceUsd) / w.addedPriceUsd) * 100 : null; return (
            <View key={w.address} style={styles.card}>
              <View style={styles.rowBetween}><Text style={styles.tokenName}>{w.symbol}</Text><Pressable onPress={() => persistWatch(watch.filter((x) => x.address !== w.address))}><Text style={styles.remove}>Remove</Text></Pressable></View>
              <Text style={styles.muted}>Added at {fmtPrice(w.addedPriceUsd)} · now {fmtPrice(live ?? null)}{move != null ? ` (${move >= 0 ? '+' : ''}${move.toFixed(1)}%)` : ''}{w.alertPct ? ` · alert ±${w.alertPct}%${w.alertedAt ? ' · fired ✓' : ''}` : ''}</Text>
              <Pressable onPress={() => check(w.address)}><Text style={styles.link}>Re-run safety check →</Text></Pressable>
            </View>) })}
          {!watch.length && <View style={styles.card}><Text style={styles.tokenName}>Nothing watched yet</Text><Text style={styles.muted}>Check a token, then tap “Watch + alert ±10%”. TailWatch polls every minute while open and fires a local notification when your level crosses — no account, no server.</Text><Pressable style={[styles.btn, styles.btnPrimary]} onPress={() => setTab('trending')}><Text style={styles.btnPrimaryText}>Browse trending pools</Text></Pressable></View>}
        </View>)}
        {tab === 'wallet' && (<View style={styles.stack}>
          <Text style={styles.section}>Seeker wallet</Text>
          <Text style={styles.muted}>Connect with Seeker Connect (Mobile Wallet Adapter) to prove wallet ownership by signing a message on devnet. No funds move, nothing is spent. On an emulator, use the Mock MWA Wallet / Fake Wallet.</Text>
          {wallet.account ? (<View style={styles.card}>
            <Text style={styles.tokenName}>Connected</Text><Text style={styles.muted}>{String(wallet.account.address)}</Text>
            <View style={styles.row}>
              <Pressable style={[styles.btn, styles.btnPrimary]} onPress={async () => { try { const signed = await wallet.signMessages(new TextEncoder().encode(`TailWatch ownership proof · ${new Date().toISOString()}`)); setWalletMsg(`Signed ✓ (${signed.length} bytes). This wallet is yours — watchlist can sync to it.`) } catch (e) { setWalletMsg(e instanceof Error ? e.message : 'Signing was declined.') } }}><Text style={styles.btnPrimaryText}>Sign ownership proof</Text></Pressable>
              <Pressable style={styles.btn} onPress={() => wallet.disconnect().then(() => setWalletMsg(null))}><Text style={styles.btnText}>Disconnect</Text></Pressable>
            </View></View>) : (
            <Pressable style={[styles.btn, styles.btnPrimary]} onPress={async () => { try { await wallet.connect(); setWalletMsg(null) } catch (e) { setWalletMsg(e instanceof Error ? `${e.message} — on a non-Seeker device install a Mobile Wallet Adapter wallet (or Mock MWA Wallet on emulator) and retry.` : 'Connect failed.') } }}><Text style={styles.btnPrimaryText}>Connect with Seeker</Text></Pressable>)}
          {walletMsg && <Text style={styles.muted}>{walletMsg}</Text>}
        </View>)}
        <Text style={styles.attribution}>Data by CoinGecko API{dataSource === 'geckoterminal-demo' ? ' · demo mode via GeckoTerminal (CoinGecko onchain) — add the Analyst key for full CoinGecko API' : ''}</Text>
      </ScrollView>
      <View style={styles.tabbar}>{(['check', 'trending', 'watch', 'wallet'] as Tab[]).map((t) => (<Pressable key={t} style={styles.tabBtn} onPress={() => setTab(t)}><Text style={[styles.tabText, tab === t && styles.tabActive]}>{t === 'check' ? '⌗ Check' : t === 'trending' ? '↗ Trending' : t === 'watch' ? '◉ Watch' : '⬢ Wallet'}</Text></Pressable>))}</View>
      <Modal visible={scanning} animationType="slide" onRequestClose={() => setScanning(false)}>
        <SafeAreaView style={styles.screen}>
          <Text style={styles.section}>Scan a token QR</Text><Text style={styles.muted}>Point at a QR containing a Solana mint address or Solana Pay link.</Text>
          {permission?.granted ? (<CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }: { data: string }) => { setScanning(false); setInput(data); check(data) }} />) : (<Text style={styles.error}>Camera permission is needed to scan. You can still paste an address.</Text>)}
          <Pressable style={styles.btn} onPress={() => setScanning(false)}><Text style={styles.btnText}>Cancel</Text></Pressable>
          <Text style={styles.attribution}>Data by CoinGecko API · authorities verified on Solana</Text>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}
function Stat({ label, value }: { label: string; value: string }) { return (<View style={styles.stat}><Text style={styles.statValue} numberOfLines={1}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>) }
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b0e14', paddingHorizontal: 18, paddingTop: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo: { color: '#e8f5ee', fontSize: 26, fontWeight: '800' },
  badge: { color: '#8ef5c0', borderColor: '#1f3d2e', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, overflow: 'hidden' },
  tagline: { color: '#9aa3b2', marginTop: 4, marginBottom: 12 },
  body: { paddingBottom: 24 }, stack: { gap: 12 },
  input: { backgroundColor: '#151a24', color: '#e8f5ee', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#232b3a' },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: { backgroundColor: '#1b2230', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  btnPrimary: { backgroundColor: '#8ef5c0' }, btnText: { color: '#e8f5ee', fontWeight: '700' }, btnPrimaryText: { color: '#0b0e14', fontWeight: '800' },
  chip: { borderColor: '#232b3a', borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }, chipText: { color: '#9aa3b2', fontSize: 13 },
  card: { backgroundColor: '#121722', borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: '#1e2635' },
  tokenName: { color: '#e8f5ee', fontSize: 18, fontWeight: '800' }, muted: { color: '#9aa3b2' },
  headline: { fontSize: 16, fontWeight: '800' }, price: { color: '#e8f5ee', fontSize: 20, fontWeight: '700' },
  scoreRing: { width: 72, height: 72, borderRadius: 36, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  scoreNum: { fontSize: 24, fontWeight: '900' }, scoreLbl: { color: '#7a8194', fontSize: 11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { width: '31%', backgroundColor: '#0e131d', borderRadius: 12, padding: 10 },
  statValue: { color: '#e8f5ee', fontWeight: '800' }, statLabel: { color: '#7a8194', fontSize: 11, marginTop: 2 },
  signal: { flexDirection: 'row', gap: 8 }, signalText: { color: '#c6cdd8', flex: 1 }, signalLabel: { fontWeight: '800', color: '#e8f5ee' },
  fine: { color: '#5f6779', fontSize: 12 }, error: { color: '#ff8a80' },
  section: { color: '#e8f5ee', fontSize: 20, fontWeight: '800' }, remove: { color: '#ff8a80', fontWeight: '700' }, link: { color: '#8ef5c0', fontWeight: '700' },
  attribution: { color: '#5f6779', textAlign: 'center', marginTop: 18, fontSize: 12 },
  tabbar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#1e2635', paddingVertical: 10 },
  tabBtn: { flex: 1, alignItems: 'center' }, tabText: { color: '#7a8194', fontWeight: '700' }, tabActive: { color: '#8ef5c0' },
  camera: { flex: 1, borderRadius: 18, overflow: 'hidden', marginVertical: 14 },
})
