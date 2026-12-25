# V10.6.1 — NIFTY OI + Price Action Confirmation

## Added
- Top 5 OTM Worker snapshots now retain same-contract LTP alongside OI baselines.
- Each OTM contract returns consecutive-refresh premium change in points and percent, separately from OI change.
- Added a read-only NIFTY OI + Price Action confirmation panel.
- The panel checks whether at least 3 of 5 same-side OTM premiums have risen by at least 0.30% across fresh consecutive snapshots.
- Displays descriptive OI/premium buildup and short-covering counts, without claiming that OI alone identifies buyer/writer intent.
- OTM confirmation is blocked unless all ten option timestamps and the underlying analysis pass freshness/session checks.
- Legacy performance and manual multi-source/paper decision panels are hidden.

## Decision boundaries
- OTM breadth is supplementary confirmation, not an autonomous buy signal.
- It cannot override an invalid underlying data gate or the existing ATM premium confirmation requirement.
- First refresh establishes the same-contract baseline; a later successful refresh is required.
- ΔOI and premium changes are consecutive-refresh comparisons, not exchange-reported daily changes.
- No broker order endpoints are added; no paper-trading UI is shown.

## Deployment
- Replace the existing Cloudflare Worker code with `worker.js`.
- Publish the frontend files to GitHub Pages.
- Preserve existing secrets, `KITE_SESSIONS` KV binding and environment variables.
