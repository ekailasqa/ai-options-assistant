# AI Options Assistant V10.5.7 — Consolidated diagnostics release

This release consolidates the remaining timestamp and PCR-display clarifications against the supplied V10.5.5 source.

## Changes
- Exposes timestamp provenance for each spot and option quote: Kite `timestamp` when available, otherwise `last_trade_time` as a reference timestamp.
- Adds explicit aggregate timestamp scope descriptions to the Worker responses.
- Labels the option-chain panel as its displayed ±₹250 strike scope and the automatic NIFTY/BANK NIFTY panels as their respective ATM ±₹500 scopes. Their PCR values and oldest-timestamp ages are therefore not expected to match.
- Marks PRICE, EMA20, RSI14 and CANDLE diagnostic outcomes as `HISTORICAL ONLY` whenever the complete live data gate is not valid.
- Marks option-premium diagnostic confirmation as blocked whenever live data validation fails.
- Preserves existing five-point signal conditions, stale-data/session blocking, premium-baseline rules, volume suppression and read-only Kite behaviour.

## Deployment
1. Deploy the frontend files (`app.js`, `index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `market-hero.svg`, icons) to the existing GitHub Pages repository.
2. Deploy `worker.js` to the existing Cloudflare Worker.
3. Preserve existing Cloudflare secrets, `KITE_SESSIONS` KV binding and environment variables.
4. Hard-refresh the site / clear its cached service-worker assets.

## Validation performed
- JavaScript syntax checks (`node --check`) on all JavaScript files in this package.
- ZIP integrity test.

Live Zerodha requests and live-session signal behaviour have not been tested in this build environment.
