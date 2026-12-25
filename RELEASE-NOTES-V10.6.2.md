# AI Options Assistant V10.6.2

## NIFTY-only interface and data-quality hardening

- Removed BANK NIFTY from the automatic-analysis UI and automatic market fetch. The dashboard now presents NIFTY only.
- Kept NIFTY Top 5 OTM CE/PE monitoring and OI + price-action confirmation.
- OI and premium deltas are now calculated only between fresh exchange-timestamped snapshots during the same NSE regular session.
- Closed-session or stale quote comparisons are suppressed and shown as unavailable, rather than displaying zero or carrying an overnight baseline forward.
- The Worker does not overwrite the OTM baseline outside the NSE session or when any required exchange timestamp is stale/missing.
- The first fresh in-session snapshot establishes the baseline; a later fresh in-session snapshot is required for comparison.
- No order placement, modification, cancellation or paper-trading UI is enabled.

## Deployment

Deploy `worker.js` to the existing Cloudflare Worker and upload the frontend files to the existing GitHub Pages repository. Preserve existing Worker secrets, KV binding and environment variables.

## Validation

JavaScript syntax checks and ZIP integrity checks are required before deployment. Live Kite data behaviour must be verified during NSE market hours.
