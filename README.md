# AI Options Assistant V6

Mobile-first installable PWA for local paper-trading practice.

## V6 changes
- V6 dashboard branding and refreshed mobile screenshot journal.
- Upload, preview and delete PNG/JPG/WEBP chart screenshots using IndexedDB in the current browser. Maximum 12 images, 10 MB each. Images are not sent to a server.
- CSV export, JSON trade-history backup and restore.
- Service-worker cache version changed to V6 so deployed clients fetch updated assets.
- Existing V3 paper-trade storage key is retained for compatibility.

## Limitations
No live market feed, option chain, OI, PCR, indicator engine, AI signals, Zerodha/Kite integration, broker-side risk lock, real orders or background push alerts. WAIT is a placeholder, not a trade recommendation. Trades and screenshots are local to this browser; clear site data may delete them. JSON backup includes trade history only, not screenshots.

## Deploy
Upload the contents of this folder to the GitHub repository root. For Vercel select Framework Preset: Other, leave Build Command blank, and set Output Directory to `.`. No environment variables are required.

Serve locally using `python -m http.server 8000`. Service workers require localhost or HTTPS.

Never commit API keys, access tokens, passwords or TOTP codes to a public repository.
