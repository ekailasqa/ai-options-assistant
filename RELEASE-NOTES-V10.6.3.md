# V10.6.3 — NIFTY Historical Replay

## Added
- Read-only Historical Replay panel for a completed NIFTY session.
- Cloudflare Worker route: `GET /api/zerodha/historical-replay?date=YYYY-MM-DD&expiry=YYYY-MM-DD`.
- Fetches NIFTY 5-minute candles and five OTM CE + five OTM PE contract candles from Kite historical data.
- Derives the reference ATM from the first NIFTY 5-minute candle close and fixes the ten-contract set for the replay.
- Displays aligned 5-minute spot, EMA20, RSI14, premium breadth, and summed consecutive-candle OI changes.
- Displays contract coverage and explicit replay limitations.

## Safety and interpretation
- Read-only; no orders or paper-trading actions.
- Historical replay is separate from live NIFTY analysis.
- OI change is consecutive 5-minute candle OI difference, not exchange-reported daily ΔOI.
- The selected five OTM contracts per side are fixed from first-candle ATM; strikes do not roll intraday.
- The replay does not model bid/ask, fills, slippage, brokerage, taxes, or execution.
- Historical option candle availability depends on Kite API access and contract availability in the NFO instrument master.
- Missing contract candles are not treated as zero or confirmation.

## Deployment
1. Deploy `worker.js` to the existing Cloudflare Worker.
2. Upload the frontend files, including `index.html`, `app.js`, and `styles.css`, to GitHub Pages.
3. Preserve existing secrets, KV binding, and environment variables.
4. Connect Zerodha read-only, choose date and expiry, and run Historical Replay.

## Validation
- `node --check worker.js` passed.
- `node --check app.js` passed.
- ZIP integrity checked after packaging.
- Live Kite historical-data response not testable without the user's active authenticated Kite session.
