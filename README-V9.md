# AI Options Assistant V9 — Multi-source decision support

## What's new
- Multi-source confluence panel for StockMojo OI/change-OI bias, TradingView EMA 9/21 + VWAP, GIFT NIFTY indication, and Kite option-chain confirmation.
- Transparent score from -4 to +4. CE bias requires score >= +3 and bullish option-chain confirmation. PE bias requires score <= -3 and bearish option-chain confirmation. Otherwise NO TRADE.
- Paper quantity estimate = floor(planned risk / premium stop distance), with planned risk capped at ₹150.
- Existing Kite read-only account summary and NIFTY option quote snapshot are retained.
- No broker order placement, modification, cancellation, or automated execution is implemented.

## Important data-source limitations
- Kite market data is fetched as manual quote snapshots, not continuous WebSocket streaming.
- The app does not directly connect to or scrape StockMojo, TradingView, or GIFT NIFTY. Enter those observations manually from the services you use.
- Kite quote snapshots supply LTP, volume and OI fields. This app does not calculate or claim real-time change in OI from StockMojo; use StockMojo's displayed change-OI reading when entering the OI bias.
- The decision panel is a deterministic rules-based confluence calculator, not a generative AI prediction model. It is decision support only, not a recommendation to trade.
- Verify expiry, instrument, market hours, liquidity, bid/ask spread, lot size, and all values independently before paper testing.

## Deployment
1. Keep a backup of your current V8/V8.3 GitHub repository and Cloudflare Worker.
2. Upload the contents of this ZIP to the existing GitHub repository (replace the matching frontend files, including `index.html`, `app.js`, `styles.css`, and `sw.js`).
3. Deploy `worker.js` to the existing Cloudflare Worker only after checking it in the editor. Keep the existing `KITE_API_KEY`, `KITE_API_SECRET`, `KITE_SESSIONS` KV binding, `FRONTEND_ORIGIN`, and `FRONTEND_URL` settings.
4. Verify the Worker health endpoint, then open the GitHub Pages app and test the decision panel before reconnecting Kite.
5. If Cloudflare reports a syntax error, do not repeatedly deploy. Preserve the current deployed Worker and inspect the exact error line.

## Existing safety configuration
- Paper trading: enabled.
- Real orders: disabled.
- Capital reference: ₹10,000.
- Planned risk per trade: ₹150.
- Daily loss limit: ₹500.
- Maximum paper entries/day: 3.

This software is provided for educational/testing purposes and does not provide investment advice.


## V9.3 additions
- Adds manual TradingView RSI 14 input to confluence scoring.
- Displays PCR trend, largest displayed CE/PE OI concentration strikes, snapshot-to-snapshot OI deltas, and quote freshness.
- Snapshot OI change is explicitly not represented as exchange-reported day change.
- GIFT NIFTY and TradingView remain manual inputs; no unsupported external scraping.
- No IV estimation and no real order placement.


## V9.4 additions
- Adds OI/premium snapshot-based buildup labels at the largest displayed CE and PE OI concentration strikes.
- Labels largest CE OI concentration as potential resistance and largest PE OI concentration as potential support, with explicit non-guarantee disclaimer.
- Explicitly reports that exchange-reported daily Change in OI is unavailable from the current Kite quote response; no fabricated day-change values.
- Preserves quote freshness checks, PCR, totals, manual external inputs and paper-only operation.


## V9.5 update
- Adds quote age and unchanged-snapshot detection.
- The decision engine blocks CE/PE bias when the latest Kite snapshot is stale, missing, or has no material change from the previous snapshot.
- Corrects the five-input confluence calculation so RSI 14 is included and the option-chain confirmation index is valid.
- The app remains read-only with Zerodha; no order placement is implemented.
- Snapshot OI delta remains consecutive-refresh comparison, not exchange-reported daily Change in OI.


## V9.6 exchange-timestamp guard
- Separates Worker/API response time from the exchange-provided Kite quote timestamp.
- Displays LIVE, DELAYED, MARKET CLOSED, or an awaiting/unknown timestamp state.
- Blocks paper CE/PE bias outside the weekday NSE regular-session time window or unless a recent exchange quote timestamp is available.
- NSE holiday calendars are not embedded; a weekday session window is not proof that the exchange is open.
- Still uses on-demand Kite quote snapshots, not WebSocket streaming.


## V9.7 capital planner configuration
- Live market data / manual execution workflow; no broker order placement is implemented or enabled.
- Initial options allocation: INR 10,000; INR 15,000 reserve remains unallocated.
- Proposed paper risk cap: INR 100 per trade; daily loss stop: INR 200; maximum two recorded trades per day.
- Position sizing rounds down to whole lots using the lot size entered by the user. Verify the current contract lot size before calculating.
- The calculator is a planning aid only; actual losses can exceed planned risk due to slippage, gaps and charges.
