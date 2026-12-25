# V10.6.4 — Historical Signal Validation & Automatic Refresh

## Changes
- Historical replay now evaluates both five-candle breakout/breakdown and EMA20 pullback/reversal setups.
- A historical candidate is breadth-validated only when at least 3 of 5 same-side OTM premiums rise versus the immediately previous 5-minute candle.
- OI delta remains descriptive context and never acts as a standalone trigger.
- Replay calculates forward NIFTY directional points and fixed-basket average option-premium percentage movement after 3, 6 and 12 candles.
- Summary reports price setups, breadth-validated candidates and 3-candle positive/negative follow-through counts.
- Automatic polling is staggered: NIFTY/ATM analysis, displayed option chain, and Top 5 OTM basket each refresh every 15 seconds on separate 5-second offsets. Polling stops outside the NSE regular session window.

## Important limitations
- Historical forward movement is descriptive, not an executable backtest. It excludes bid/ask spread, fills, slippage, brokerage and taxes.
- The five-contract basket is fixed from first-candle ATM and does not roll intraday.
- Premium breadth uses close-to-close premium direction, not a live 0.3% threshold.
- OI is not proof of buyer/writer intent and is not a directional trigger.
- Kite REST polling is not a WebSocket stream. Browser must remain open and online. Zerodha session may require daily reconnection.
- No order placement, modification or cancellation is implemented.

## Deployment
1. Upload the frontend files to the existing GitHub Pages repository.
2. Replace the Cloudflare Worker code with `worker.js`.
3. Keep existing Worker secrets, `KITE_SESSIONS` KV binding, and environment variables unchanged.
4. No new secrets or bindings are required.
