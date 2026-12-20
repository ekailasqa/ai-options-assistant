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


## V8.1 connection diagnostics

The frontend now validates that the Kite API key is a complete alphanumeric value (5–64 characters) and reports non-JSON backend responses explicitly instead of showing a misleading JSON parse error.

For the Cloudflare Worker, confirm that:
- `GET /api/zerodha/summary` returns JSON with `Content-Type: application/json`.
- The response includes `Access-Control-Allow-Origin: https://ekailasqa.github.io`.
- The OPTIONS preflight allows `GET` and the `X-Kite-Api-Key` request header.
- The callback exchanges the one-time `request_token` with Kite, then stores the resulting access token/session in the configured KV namespace.
- The summary route validates that stored session with Kite before returning `{"connected": true, ...}`.

A successful HTTP 200 from `/auth/zerodha/callback` only proves that the callback handler ran. It does not, by itself, prove that the Kite token exchange and KV persistence succeeded.
