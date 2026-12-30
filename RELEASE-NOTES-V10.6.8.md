# AI Options Assistant V10.6.8 — Automatic Live NIFTY Expiry

## Changes
- Live NIFTY option-chain, automatic analysis inputs and Top 5 OTM monitoring now share one expiry resolver.
- The resolver selects the nearest unexpired expiry present in the current Kite NFO instrument master and requires both CE and PE contracts.
- The instrument master is cached under a trading-date-specific KV key for up to 12 hours. A new India trading date uses a new key, avoiding a stale prior-day contract list.
- The trading date is calculated in Asia/Kolkata, not UTC.
- The selected expiry and selection basis are returned in live API responses for diagnostics.
- If no valid unexpired expiry with both CE and PE exists, the live endpoint fails closed instead of silently choosing a hardcoded expiry.

## Unchanged
- Historical Replay expiry remains manually selected and is not auto-overwritten.
- NIFTY-only scope; no SENSEX or BANK NIFTY signal influence.
- Existing strategy calculations, signal thresholds, alerts and recommended-contract display are unchanged.
- Read-only Kite access only. No order placement, modification, cancellation or broker-side stop/target management. All orders remain manual.

## Validation
- `app.js` and `worker.js` JavaScript syntax checked with Node.js.
- The expiry resolver was statically reviewed for nearest-date ordering and CE/PE availability.
- Live expiry selection and quote retrieval still require deployment and verification against the user's authenticated Kite instrument master during a market session.
