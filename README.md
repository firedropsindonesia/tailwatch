# TailWatch — scan any Solana token, know if it is safe to touch

**Long Tail Hackathon (CoinGecko API × Superteam) · Seeker Mobile Apps track**

Long-tail Solana tokens are where people get rekt: a mint address is shared in
a chat or as a QR, with no fast phone-native way to answer *can I actually
exit this, or is the liquidity fake-thin?* TailWatch answers in five seconds,
on the device where the decision happens.

## What it does
- **⌗ Scan / paste a mint** (camera QR, Solana Pay links, paste) → instant
  **0–100 safety score** with explainable signals: deepest-pool liquidity,
  FDV-vs-liquidity, volume turnover, 24h move violence, buy/sell balance — plus
  **mint & freeze authority verified live on Solana mainnet RPC**.
  Missing data lowers the score instead of being treated as safe.
- **↗ Trending Solana pools** — tap to safety-check before aping.
- **◉ Watchlist + alerts** — persisted on-device, refresh every minute,
  crossing your ±% alert fires a local notification.
- **⬢ Seeker wallet** — one-tap Seeker Connect (MWA) + sign ownership-proof
  message on devnet. No funds move. Emulator: Mock MWA Wallet / Fake Wallet.
- **Share verdict**, USD + IDR pricing (with CoinGecko key).

| Safety check | Trending pools | Seeker wallet | Watchlist |
|---|---|---|---|
| ![Check](docs/screenshots/1-check.png) | ![Trending](docs/screenshots/2-trending.png) | ![Wallet](docs/screenshots/3-wallet.png) | ![Watch](docs/screenshots/4-watch.png) |

*Screenshots: real TailWatch UI (web render of the same React Native screens,
412×915) with live CoinGecko/GeckoTerminal data captured 12 Dec 2026. Camera
QR scanning, notifications and Seeker Connect are Android-native.*

## How CoinGecko API is used
Every number on screen comes from CoinGecko onchain data:
| Screen | Endpoint |
|---|---|
| Token safety report | `GET /onchain/networks/solana/tokens/{address}?include=top_pools` |
| Trending pools | `GET /onchain/networks/solana/trending_pools?include=base_token` |
| USD→IDR | `GET /simple/price?ids=tether&vs_currencies=idr` |

With `EXPO_PUBLIC_COINGECKO_API_KEY` (free Analyst key for Long Tail builders)
calls go to `pro-api.coingecko.com` with `x-cg-pro-api-key`. Without a key:
clearly-labelled demo mode via GeckoTerminal public API (CoinGecko's onchain
product, same shape). “Data by CoinGecko API” attribution on every screen.

## How Solana is used
Seeker Connect / Mobile Wallet Adapter (official `expo-kit-minimal` template):
connect, restore, `signMessages` on devnet. Mint/freeze authority via mainnet
`getAccountInfo` (jsonParsed). Mint addresses + Solana Pay QR parsing;
mainnet onchain pool data via CoinGecko.

## Run it (judges)
```bash
npm install
cp .env.example .env.local   # optional: add CoinGecko Analyst key
npx tsc --noEmit && npm test # typecheck + unit tests (risk engine)
npm run android              # dev build; Expo Go cannot load Seeker Connect
```
Or install the submitted APK directly (package `fun.elsamhan.tailwatch`),
then: tap **Try BONK**, open **Trending**, add a **Watch + alert**, connect a
wallet in the **Wallet** tab (Mock MWA Wallet works on emulator).
Web demo of the same UI: `npx expo export --platform web`, serve `dist/`
(camera/MWA native-only there; deep links `/?tab=trending`, `/?check=<mint>`).

## Build the APK (free, no Expo account)
Local Gradle (JDK 17 + Android SDK 36):
```bash
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk (installable, debug-signed for sideload judging)
```
Or free Expo account: `eas build -p android --profile preview` (APK profile
in `eas.json`).

## Architecture
```
app/index.tsx                  4 tabs: Check · Trending · Watch · Wallet (+ QR scanner)
lib/coingecko.ts               CoinGecko onchain client (+ demo mode, mint/freeze RPC)
lib/risk.ts                    explainable 0-100 risk engine (pure, unit-tested)
components/seeker-wallet-provider.tsx   Seeker Connect / MWA wiring
stubs/                         web-only stubs for native modules
```

## Tech
Expo 58 · React Native 0.88 · TypeScript · Seeker Connect 0.2 · Solana Kit ·
expo-camera · expo-notifications · AsyncStorage.

## Honest limits
Score is an explainable heuristic, not financial advice or a rug guarantee
(holder concentration / LP burn are next signals). Alerts poll while
the app is open; background push needs a server, out of scope for a free
no-backend build. Wallet signing devnet-only; market data mainnet.

Built during Long Tail (1–15 Dec 2026) from the official Solana Mobile
`expo-kit-minimal` template; all product code is new. Team X: @tiyouls ·
Superteam: @elsamhan.
