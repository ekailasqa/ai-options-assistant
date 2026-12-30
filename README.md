# AI Trading Assistant V8 — Cloudflare Worker edition

## Files
Upload the contents of this folder to the root of the GitHub Pages repository, replacing the existing frontend files:
- `index.html`
- `app.js`
- `styles.css`
- `sw.js`
- `manifest.webmanifest`
- `market-hero.svg`
- `icon-192.webp`
- `icon-512.webp`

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


V9.7.1 hotfix: backend JSON diagnostics, Kite timestamp normalization and same-session OI baseline.


V9.7.2 validation hotfix: first/outside-session snapshots are not marked changed; exchange timestamp is shown in IST; service-worker cache refreshed.


## V10.5.2 validation improvements
- Expanded signal diagnostics for each of the five entry checks and the overall data gate.
- RSI confirmation follows the configured thresholds: CE above 55; PE below 45.
- VWAP remains supplementary and is displayed only when valid intraday volume is available; it does not independently create a trade signal.
- Candle and option-chain freshness/quality checks continue to block a signal when required data is missing or stale.
- CE/PE premium confirmation requires a subsequent snapshot of the same strike; the first snapshot establishes the baseline.
- The frontend remains read-only and does not submit orders.

### Deployment note
This ZIP contains the frontend and Cloudflare Worker source. Deploy the frontend files to GitHub Pages and deploy `worker.js` separately to the existing Cloudflare Worker. Preserve the existing `KITE_SESSIONS` KV binding, `KITE_API_KEY`, `KITE_API_SECRET`, and frontend environment settings. Do not replace or expose secrets.

## V10.5.3 — timestamp and session validation

- Backend response timestamps are displayed separately from exchange quote timestamps; a fresh Worker response is never treated as a fresh market quote.
- Kite timestamps accept ISO/offset-aware strings, timezone-less IST strings, and numeric epoch values. Invalid/default timestamps are rejected.
- Intraday signal validation requires a fresh backend response, a fresh underlying exchange timestamp, fresh option-chain timestamps, and a recent completed 5-minute candle.
- Premium confirmation is restricted to consecutive, fresh snapshots from the same NSE session date. Overnight, stale, and out-of-session baselines are discarded.
- Outside the NSE regular session, the app labels data as reference-only and blocks intraday decisions. Exchange holidays are additionally protected by quote/candle freshness gates; the app does not claim a live exchange calendar feed.
- Existing strategy thresholds and read-only Kite integration are unchanged.


## V10.5.4 — consolidated timestamp and PCR diagnostics

- Uses one conservative quote-age value per automatic market snapshot: the oldest valid timestamp across the underlying and returned option contracts.
- Reports option timestamp coverage and timestamp spread; inconsistent or stale quote timestamps block signals.
- Derives completed-candle age from the explicit `lastCandleCompletedAt` timestamp returned by the Worker, rather than trusting a separately calculated age field.
- Blocks signals when the completed candle is missing, stale, future-dated, or inconsistent with the underlying quote timestamp.
- Labels PCR by calculation scope: NIFTY displayed-chain PCR versus each automatic market's returned option-chain PCR.
- Backend response age remains separate from exchange quote age.
- No change to the entry strategy, Kite read-only access, secrets, KV binding, or environment variables.


V10.6.2 adds the NIFTY OI + Price Action Confirmation panel. See RELEASE-NOTES-V10.6.2.md.


## V10.6.3 Historical Replay
A separate NIFTY Historical Replay panel is available for completed sessions. Default test values are 24 December 2026 and expiry 29 December 2026. It calls the existing Cloudflare Worker endpoint `/api/zerodha/historical-replay` using the short-lived session ID already held in browser session storage. No credentials are exposed to the frontend and no orders are placed.

The replay uses the first NIFTY 5-minute candle close to select ATM, then fixes five OTM CE and five OTM PE contracts for the session. It reports aligned 5-minute premium breadth and OI changes. It is an analytical replay only, not a fill-accurate backtest.


V10.6.4 adds historical breakout and EMA20 pullback validation, 3/6/12-candle forward outcome analysis, and staggered 15-second Kite REST polling for NIFTY/ATM and Top 5 OTM data. See RELEASE-NOTES-V10.6.4.md for limitations and deployment steps.


## V10.6.8 Automatic Live NIFTY Expiry

Live NIFTY option-chain, automatic analysis and Top 5 OTM monitoring use the nearest unexpired expiry from the current Kite NFO instrument master, validated for both CE and PE. The instrument master is cached by India trading date. Historical Replay continues to use the manually selected expiry. See RELEASE-NOTES-V10.6.8.md.
