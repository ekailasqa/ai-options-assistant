# V10.6.5 — Read-only workflow clarity patch

## Changes
- Replaced the obsolete visible EMA9/EMA21/VWAP checklist with the actual NIFTY manual-trading workflow.
- Made the read-only boundary explicit: the app does not place, modify, cancel, or manage broker orders.
- Corrected the market-monitor polling-offset description to match the implementation: the three 15-second polling loops start 5 seconds apart.
- Clarified that weekday/time detection is only a polling window, not an NSE holiday calendar. Recent exchange-provided timestamps remain the final live-data gate; stale or missing data must remain NO TRADE.

## Unchanged by design
- NIFTY only; BANK NIFTY remains hidden.
- Existing Kite Worker endpoints, authentication, secrets, KV binding and environment variables are unchanged.
- Existing five-check signal rules, OI calculations, option-chain calculations and historical replay logic are unchanged.
- No automatic order execution, order modification, cancellation, or broker-side risk management.

## Validation notes
- This is a UI/documentation and operational-clarity patch, not a strategy-performance upgrade.
- Historical replay remains a descriptive single-session replay, not an executable backtest. It excludes realistic fills, bid/ask, slippage, brokerage and taxes.
- Multi-session statistical validation and a verified NSE holiday calendar are not included in this patch and should be implemented only after a separately scoped, testable design.

## Deployment
1. Upload the frontend files to the existing GitHub Pages repository.
2. **Do not replace `worker.js`**; no Worker change is required.
3. Keep all existing Cloudflare secrets, KV bindings and environment variables unchanged.
4. Hard-refresh the app once after deployment (Ctrl+Shift+R).
