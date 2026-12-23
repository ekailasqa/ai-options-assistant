AI OPTIONS ASSISTANT V10.3 — NIFTY + BANK NIFTY AUTOMATIC SNAPSHOT DASHBOARD

Included:
- app.js: existing app with V10.0.2 classifier consistency logic retained.
- auto-dashboard.js: automatically fetches NIFTY and BANK NIFTY spot + nearest-expiry option-chain snapshots every 60 seconds while the page is open.
- worker.js: Cloudflare read-only endpoint /api/zerodha/auto-market for both instruments.
- index.html, styles.css, service worker, manifest and icons.

DEPLOYMENT
1. Back up the current GitHub repository and current Cloudflare Worker.
2. Upload all files except worker.js to the GitHub Pages repository root, replacing matching files.
3. Deploy worker.js to the existing Cloudflare Worker.
4. Do NOT delete or change KITE_API_KEY, KITE_API_SECRET, KITE_SESSIONS, FRONTEND_ORIGIN or FRONTEND_URL.
5. Open the app, connect Zerodha read-only if needed, then check the V10.3 dashboard.

IMPORTANT LIMITATIONS
- The dashboard is automatic for spot LTP and option-chain OI snapshots.
- This package does not calculate EMA/RSI/VWAP or claim candle-based trend automation. Those require a validated historical-candle integration; no indicators are fabricated.
- PCR is calculated from the displayed strike window only.
- It is deliberately conservative and currently displays NO TRADE without reliable trend confirmation.
- Refresh occurs every 60 seconds only while the page remains open.
- Kite integration remains read-only. No order placement, modification or cancellation exists.
- Paper trading remains enabled. Existing limits remain: ₹10,000 capital, ₹150 risk/trade, ₹500 daily loss, maximum 3 trades/day.
