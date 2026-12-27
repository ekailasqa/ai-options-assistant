# AI Options Assistant V10.6.6 — UI Cleanup & Reliability

## Scope
This is a focused frontend cleanup based on V10.6.5. The existing NIFTY strategy, Kite Worker API, historical replay calculations, quote validation and 15-second polling cadence are unchanged.

## Changes
- Removed the disconnected SENSEX placeholder; the market monitor is NIFTY-only.
- Removed hidden legacy paper-trading, paper-history, V9 manual-confluence and V10 paper-risk UI sections.
- Stopped initializing the legacy V9 and V10 panels, leaving the V10.6 NIFTY automatic analysis panel as the single signal display.
- Kept the manual execution workflow and read-only safety statement.
- Corrected the polling description to match the implementation: NIFTY/ATM analysis starts immediately, full option-chain refresh is offset by 5 seconds, and Top 5 OTM refresh is offset by 10 seconds; each repeats every 15 seconds during the configured session window.

## Unchanged
- No changes to `worker.js`, Kite authentication, API routes, secrets, KV binding or environment variables.
- No changes to EMA20, RSI14, candle setup, premium breadth, OI context or signal thresholds.
- No automatic order placement, modification, cancellation or broker-side stop/target management. All orders remain manual in Zerodha Kite.

## Validation
- JavaScript syntax checked with Node.js.
- ZIP contents and frontend references checked.
- Live Kite polling and trading-session behaviour require verification during an NSE trading session.
