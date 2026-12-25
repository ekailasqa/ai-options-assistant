# V10.6.0 — Automated NIFTY Top 5 OTM · Read-only

- Added `/api/zerodha/nifty-otm` to the existing Cloudflare Worker.
- Selects nearest unexpired NIFTY expiry from Kite NFO instrument master.
- Derives ATM from live NIFTY spot and actual listed strike grid.
- Fetches five nearest OTM CE and five nearest OTM PE contracts.
- Displays contract symbol, strike, LTP, OI, consecutive-refresh ΔOI, PCR and conservative quote timestamp.
- Persists the prior OI snapshot in the existing `KITE_SESSIONS` KV namespace with a separate key prefix and expiry/session scope.
- First refresh establishes baseline; ΔOI is not represented as exchange-reported daily ΔOI.
- Browser refreshes every 60 seconds during NSE regular-session window while connected.
- Hidden all paper-trading, trade history, reports, journal and manual paper-confluence UI.
- Worker health and summary report `paperTrading: false`; real order routes remain disabled.
- No API secrets or access tokens are exposed to frontend code.
