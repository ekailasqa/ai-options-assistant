# AI Trading Assistant V8 — Cloudflare Worker edition

## Files
Upload the contents of this folder to the root of the GitHub Pages repository, replacing the existing frontend files:
- `index.html`
- `app.js`
- `styles.css`
- `sw.js`
- `manifest.webmanifest`
- `market-hero.svg`
- `icon-192.png`
- `icon-512.png`

## Deploy on GitHub Pages (mobile)
1. Open the repository in Chrome.
2. Choose **Add file → Upload files**.
3. Upload the files above (not the containing folder).
4. Commit to the branch used by GitHub Pages (usually `main`).
5. Wait for the Pages deployment to finish.
6. Reopen the website and refresh. If it still shows V6, clear the site's cached data/service worker or open in an Incognito tab.

## Zerodha read-only connection
The Zerodha panel is included near the bottom of the page. The backend URL is prefilled:
`https://ai-trading-backend.ekailaskeshavpatil.workers.dev`

Enter only your public Kite API key in the frontend panel. Never enter the API secret or access token in the website. Those belong only in Cloudflare Worker Secrets:
- `KITE_API_KEY`
- `KITE_API_SECRET`

The Cloudflare Worker must implement:
- `GET /auth/zerodha/login?api_key=...&mode=read_only`
- `GET /auth/zerodha/callback`
- `GET /api/zerodha/status`
- `GET /api/zerodha/summary`
- `DELETE /api/zerodha/session`

The Worker should use the configured `KITE_SESSIONS` KV binding for server-side session storage and strict CORS for:
`https://ekailasqa.github.io`

## Safety
Paper trading remains enabled. Real order placement is disabled. This frontend does not store your API secret or access token. Keep all credentials private.


## V9.7 capital planner configuration
- Live market data / manual execution workflow; no broker order placement is implemented or enabled.
- Initial options allocation: INR 10,000; INR 15,000 reserve remains unallocated.
- Proposed paper risk cap: INR 100 per trade; daily loss stop: INR 200; maximum two recorded trades per day.
- Position sizing rounds down to whole lots using the lot size entered by the user. Verify the current contract lot size before calculating.
- The calculator is a planning aid only; actual losses can exceed planned risk due to slippage, gaps and charges.
