AI OPTIONS ASSISTANT V10.4 — AUTOMATIC NIFTY + BANK NIFTY
========================================================

PACKAGE CONTENTS
- app.js                 Frontend application (replace repository app.js)
- index.html             Frontend page
- styles.css             Existing V10.3 visual styles
- sw.js                  Service worker
- manifest.webmanifest   PWA manifest
- market-hero.svg        Existing market artwork
- icon-192.png           PWA icon
- icon-512.png           PWA icon
- worker.js              Cloudflare Worker (deploy separately; do NOT upload to GitHub Pages)

WHAT V10.4 ADDS
- Automatic NIFTY 50 and NIFTY BANK spot + near-expiry option-chain snapshots.
- Automatic 5-minute historical candle retrieval from Kite.
- EMA 20 and RSI 14 calculated from validated 5-minute candle closes.
- Intraday VWAP calculated from typical price and candle volume only when positive, valid volume is present. If volume is unavailable/zero/invalid, VWAP is explicitly unavailable and the decision is NO TRADE.
- Conservative CE / PE / NO TRADE rule-based decisions for each underlying.
- Quote timestamp, candle freshness, chain timestamp coverage and market-session gates.
- Existing paper journal and risk controls preserved: ₹10,000 default capital, ₹150 max risk/trade, ₹500 daily loss limit, maximum 3 paper trades/day.
- Read-only Kite integration only. No order placement, modification or cancellation routes.

DEPLOYMENT — GITHUB PAGES
1. Download/unzip this package.
2. In the GitHub repository root, replace app.js, index.html, styles.css, sw.js, manifest.webmanifest, market-hero.svg, icon-192.png and icon-512.png.
3. Do NOT upload worker.js to the GitHub Pages repository.
4. Commit the changes and wait for GitHub Pages deployment.

DEPLOYMENT — CLOUDFLARE WORKER
1. Open the existing Cloudflare Worker.
2. Replace its complete source with worker.js from this ZIP.
3. Deploy the Worker.
4. Preserve existing secrets and settings. Do not delete or recreate them:
   - Secret: KITE_API_KEY
   - Secret: KITE_API_SECRET
   - Variable: FRONTEND_ORIGIN = https://ekailasqa.github.io
   - KV binding name used by code: KITE_SESSIONS
5. Keep the Zerodha callback URL unchanged:
   https://ai-trading-backend.ekailaskeshavpatil.workers.dev/auth/zerodha/callback

IMPORTANT CONFIGURATION NOTE
The Worker source uses env.KITE_SESSIONS. If your Cloudflare KV binding is currently named SESSIONS only, either rename/bind the existing KV namespace to KITE_SESSIONS in Worker settings or change the code consistently. Do not delete the KV namespace or its stored sessions/instrument cache.

VALIDATION
- Open the app, reconnect Zerodha read-only if the existing browser session expired, and select Refresh both markets.
- Worker health should report version 10.4.0.
- During NSE market hours, the automatic panel should show separate NIFTY and BANK NIFTY cards.
- Confirm 5-minute candle count, last candle age, EMA20 and RSI14.
- VWAP may correctly show Unavailable if Kite does not provide valid positive index candle volume. In that case the app intentionally returns NO TRADE; do not substitute a guessed volume factor or manually fabricate VWAP.
- If the historical endpoint or index token cannot be resolved, automatic analysis will show an error and remain NO TRADE.

INDICATOR / SIGNAL RULES
CE bias requires: spot > EMA20, spot > VWAP, RSI14 55–70, and displayed option-chain PCR >= 1.05.
PE bias requires: spot < EMA20, spot < VWAP, RSI14 30–45, and displayed option-chain PCR <= 0.95.
Any failed freshness, candle, volume/VWAP, session, daily-loss or trade-count gate means NO TRADE.
These are transparent screening rules, not a predictive model or a guarantee of performance. A bias is not an instruction to place an order.

SECURITY
Never put KITE_API_SECRET, Kite access tokens, request tokens or session IDs into app.js, GitHub, screenshots or chat. The browser stores only the opaque short-lived app session ID in sessionStorage. Real orders remain disabled.
