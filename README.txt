AI OPTIONS ASSISTANT V10.4.3 — AUTOMATIC NIFTY + BANK NIFTY
=========================================================

PACKAGE CONTENTS
- app.js, index.html, styles.css, sw.js, manifest.webmanifest, market-hero.svg, icon-192.png, icon-512.png: GitHub Pages frontend.
- worker.js: Cloudflare Worker source (deploy separately; do not upload to GitHub Pages).

WHAT THIS BUILD INCLUDES
- Cleaner responsive market-analysis interface; paper-trading UI, journal, P&L, risk tracker and trade-history screens are hidden/removed from the visible experience.
- Automatic NIFTY 50 and NIFTY BANK spot and near-expiry option-chain snapshots.
- Kite 5-minute historical candles for both indices.
- EMA 20 and RSI 14 from completed 5-minute candles.
- Intraday VWAP only when valid positive candle volume is available; otherwise the dashboard clearly reports VWAP unavailable and blocks directional bias.
- Conservative CE BIAS / PE BIAS / NO TRADE screening with quote, option-chain, candle-freshness and market-session gates.
- Kite integration remains read-only. The app does not place, modify or cancel orders.

DEPLOYMENT — GITHUB PAGES
1. Unzip this package.
2. Replace these files in the repository root: app.js, index.html, styles.css, sw.js, manifest.webmanifest, market-hero.svg, icon-192.png and icon-512.png.
3. Do not upload worker.js to GitHub Pages.
4. Commit and wait for GitHub Pages to deploy.

DEPLOYMENT — CLOUDFLARE WORKER
1. Open the existing Worker and replace its complete source with worker.js.
2. Deploy the Worker.
3. Preserve the existing secrets, environment variables and KV namespace. Do not delete/recreate them:
   - KITE_API_KEY (secret)
   - KITE_API_SECRET (secret)
   - FRONTEND_ORIGIN = https://ekailasqa.github.io
   - KV binding used by source = KITE_SESSIONS
4. Keep callback URL unchanged:
   https://ai-trading-backend.ekailaskeshavpatil.workers.dev/auth/zerodha/callback

VALIDATION
- Open the deployed app and connect Zerodha using the existing read-only connection flow.
- Select “Refresh both markets”. During NSE market hours, separate NIFTY and BANK NIFTY cards should appear.
- Check the 5-minute candle count, last completed candle age, EMA20, RSI14, VWAP status, spot timestamp and option-chain PCR.
- The Worker attaches historical-candle indicators and per-index diagnostics to each market response. The dashboard shows the resolved instrument symbol/token, raw/valid/completed/rejected candle counts, retrieval status, last completed candle timestamp, and any safe error message. Each index candle request is isolated so a failure for one index does not hide the other index. If Kite rejects the historical endpoint, an index token cannot be resolved, or required data is stale/incomplete, the dashboard remains NO TRADE and shows the reason.
- VWAP may be unavailable if Kite index candles do not contain valid positive volume. Do not guess a volume conversion or fabricate VWAP.

SIGNAL SCREENING
- The V10.5.1 five-point entry engine uses PRICE, EMA20 direction, RSI14, completed-candle breakout/pullback confirmation and same-strike option-premium confirmation. PCR and VWAP are displayed as context, not mandatory signal gates.
- These are deterministic screening rules, not predictive AI, a guarantee, or an instruction to place an order.

SECURITY
Never place KITE_API_SECRET, Kite access tokens, request tokens or session IDs in frontend files, GitHub, screenshots or chat. The browser stores only the app's opaque short-lived session ID. No order-placement route is included.

VALIDATION LIMITATION
The Kite timestamp parser now correctly recognizes timezone offsets such as +0530 and timezone-less IST timestamps. Rejection diagnostics distinguish timestamp, OHLCV and row-shape failures. JavaScript syntax and package contents were checked locally. A live end-to-end Kite test cannot be performed from this build environment because it cannot use your private Zerodha session or deploy to your Cloudflare account. Confirm the live response after deploying and reconnecting; do not treat the package as live-verified until that succeeds.


V10.5.1 FINAL FIVE-POINT ENTRY SCREEN — BREAKOUT + PULLBACK
- Main decision screen shows PRICE, EMA 20, RSI 14, completed 5-minute CANDLE and ATM OPTION PREMIUM for NIFTY and BANK NIFTY.
- Breakout CE setup: spot above rising EMA20, RSI 55-70, latest completed 5-minute candle closes above the previous 5 completed candles' high, and same-strike ATM CE premium rises at least 0.3% versus the previous refresh.
- Breakout PE setup: spot below falling EMA20, RSI 30-45, latest completed 5-minute candle closes below the previous 5 completed candles' low, and same-strike ATM PE premium rises at least 0.3% versus the previous refresh.
- Pullback CE setup: rising EMA20; one of the preceding three completed candles tests/holds the EMA20 zone (0.15% tolerance); the latest completed candle is bullish, closes above the immediately prior candle high and above EMA20; same-strike ATM CE premium rises at least 0.3%.
- Pullback PE setup: falling EMA20; one of the preceding three completed candles tests/rejects the EMA20 zone (0.15% tolerance); the latest completed candle is bearish, closes below the immediately prior candle low and below EMA20; same-strike ATM PE premium rises at least 0.3%.
- Option premium comparison uses the current ATM strike in both snapshots, so an ATM shift does not compare different strikes. First refresh establishes a baseline.
- The first quote refresh establishes a premium baseline; refresh again for premium comparison. Missing/stale/conflicting inputs return NO TRADE.
- VWAP is displayed as supplemental information only when valid positive candle volume is available; it is not required for the five-point decision.
- Paper-trading UI is hidden. Kite remains read-only; no order placement is implemented.
- The decision is deterministic screening, not a predictive AI model or guaranteed trading signal.


V10.6.4 adds historical breakout and EMA20 pullback validation, 3/6/12-candle forward outcome analysis, and staggered 15-second Kite REST polling for NIFTY/ATM and Top 5 OTM data. See RELEASE-NOTES-V10.6.4.md for limitations and deployment steps.
