# AI Options Assistant V10.8.0 — Historical Replay Defaults

## Changes
- Removed stale hardcoded Historical Replay market date and expiry defaults.
- After a valid Zerodha read-only session is present, the frontend requests `/api/zerodha/historical-replay/defaults`.
- The Worker determines the latest completed NIFTY trading session from Kite daily index candles (excluding today's in-progress candle).
- The Worker suggests the nearest currently listed NIFTY expiry on or after that historical session, with both CE and PE contracts present.
- The UI displays the returned defaults and allows manual edits to both fields.
- If defaults cannot be loaded, the UI explains the reason and leaves manual selection available.

## Preserved
- Live market expiry auto-selection remains unchanged.
- Historical replay execution logic and strategy calculations remain unchanged.
- NIFTY-only and Kite read-only. No order placement, modification, cancellation, or automated execution.

## Deployment and validation
- Deploy the updated `worker.js` to the existing Cloudflare Worker.
- Upload updated frontend files including `app.js`, `index.html`, and `sw.js` to GitHub Pages.
- Existing Kite secrets, KV binding, callback URL, and environment variables are unchanged.
- JavaScript syntax checks are required before deployment. Actual default dates depend on Kite daily candle and current instrument-master responses.
