# Zerodha + Cloudflare Worker deployment notes

This project uses a Cloudflare Worker as the secure Kite Connect backend.

## Important contract fix

The frontend stores the opaque session ID returned by the Worker callback in `sessionStorage` and sends it as `Authorization: Bearer <session-id>` to `/api/zerodha/summary`. The Worker validates that session ID against the `KITE_SESSIONS` KV binding. The Kite API secret and access token remain on the Worker.

## Cloudflare Worker settings

Deploy the updated `worker.js` as the existing Worker script (do not create a second Worker). Configure:

- Secret `KITE_API_KEY`
- Secret `KITE_API_SECRET`
- Text variable `FRONTEND_ORIGIN` = `https://ekailasqa.github.io`
- Text variable `FRONTEND_URL` = `https://ekailasqa.github.io/ai-options-assistant/`
- KV binding variable name `KITE_SESSIONS` mapped to your existing KV namespace (for example, `KITE_SESSION_STORE`)

Register this exact redirect URL in Kite Connect:

`https://ai-trading-backend.ekailaskeshavpatil.workers.dev/auth/zerodha/callback`

Deploy the Worker after saving bindings and secrets. Do not put `KITE_API_SECRET` or any access token in GitHub Pages.

## GitHub Pages

Upload the updated `index.html`, `app.js`, `styles.css`, and the remaining site assets. The `worker.js` file is for Cloudflare only; it does not need to be hosted by GitHub Pages. Paper-trading panels, trade history, reports, image journal and manual paper-confluence panels are hidden in this read-only release.

## Automated NIFTY Top 5 OTM

The Worker endpoint `/api/zerodha/nifty-otm` downloads/caches the NFO instrument master, selects the nearest unexpired NIFTY expiry, derives ATM from the live NSE:NIFTY 50 spot quote, and fetches the five nearest OTM CE strikes above ATM plus five nearest OTM PE strikes below ATM. It returns LTP, OI, quote timestamps, totals and PCR for this exact ten-contract scope.

The first successful refresh establishes the OI baseline. Later refreshes calculate ΔOI against the immediately previous successful refresh for the same session date, expiry and contract. This is not exchange-reported daily ΔOI. The OI baseline is stored in the existing `KITE_SESSIONS` KV namespace under a separate key prefix; no new binding is required.

The frontend refreshes this endpoint on demand and every 60 seconds while the NSE regular-session window is open and a Kite session is available. This is browser-driven polling: it runs while the app is open, not as a background Cloudflare Cron job. No order endpoint is implemented or called.

## Verify

1. Open the Worker root URL and confirm it returns JSON with `status: online`.
2. In the app, select Connect read-only and complete Kite login.
3. Return to the app and tap Check connection. The request should include `Authorization` and the Worker should return JSON.
