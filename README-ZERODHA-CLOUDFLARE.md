# Zerodha + Cloudflare Worker deployment notes

This project uses a Cloudflare Worker as the secure Kite Connect backend.

## Important contract fix

The frontend stores the opaque session ID returned by the Worker callback in `sessionStorage` and sends it as `Authorization: Bearer <session-id>` to `/api/zerodha/summary`. The Worker validates that session ID against the `KITE_SESSIONS` KV binding. The Kite API secret and access token remain on the Worker.

## Cloudflare Worker settings

Deploy `worker.js` as the Worker script. Configure:

- Secret `KITE_API_KEY`
- Secret `KITE_API_SECRET`
- Text variable `FRONTEND_ORIGIN` = `https://ekailasqa.github.io`
- Text variable `FRONTEND_URL` = `https://ekailasqa.github.io/ai-options-assistant/`
- KV binding variable name `KITE_SESSIONS` mapped to your existing KV namespace (for example, `KITE_SESSION_STORE`)

Register this exact redirect URL in Kite Connect:

`https://ai-trading-backend.ekailaskeshavpatil.workers.dev/auth/zerodha/callback`

Deploy the Worker after saving bindings and secrets. Do not put `KITE_API_SECRET` or any access token in GitHub Pages.

## GitHub Pages

Upload the updated `app.js` and the rest of the site files. The `worker.js` file is for Cloudflare only; it does not need to be hosted by GitHub Pages.

## Verify

1. Open the Worker root URL and confirm it returns JSON with `status: online`.
2. In the app, select Connect read-only and complete Kite login.
3. Return to the app and tap Check connection. The request should include `Authorization` and the Worker should return JSON.
