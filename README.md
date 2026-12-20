# AI Options Trading Assistant — Prototype v0.1

A lightweight installable PWA shell for Android. It is currently a **local paper-trading prototype**.

## Included
- Mobile-first dashboard for NIFTY 50 and SENSEX
- User-selected ₹10,000 capital, ₹500 daily loss limit, ₹150 planned risk per trade
- Local paper P&L tracker
- Session-window display using Asia/Kolkata time
- Browser notification permission test
- PWA manifest and service worker for install/offline shell

## Not included yet
- No Zerodha/Kite Connect login or live quotes
- No option-chain, OI, PCR, candle feed or technical signal calculations
- No server-side monitoring or reliable push notifications while the phone is off
- No real orders, broker-side risk lock, or trade execution

## Run locally
Serve this folder over HTTPS or localhost (service workers require a secure context). For example:
`python -m http.server 8000`
Then open `http://localhost:8000` in a browser. For installation on Android, deploy the folder to an HTTPS host, open it in Chrome, then use **Add to Home screen**.

## Next production steps
1. Create a backend (Node.js/TypeScript) and store Kite API credentials only as server-side secrets.
2. Implement Kite Connect OAuth/login, instrument-token lookup and WebSocket market data.
3. Add verified candle/option-chain ingestion and deterministic signal/risk rules.
4. Add a persistent database and server-side daily loss lock.
5. Add Firebase Cloud Messaging for screen-off push alerts.
6. Paper-trade and validate the strategy before considering broker order placement.

Never paste API keys, API secrets, access tokens, passwords or TOTP codes into a chat or client-side code.
