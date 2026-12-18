# TRADER X — Live Data Starter

A starter server for the TRADER X market-data dashboard.

## Current status

- The first version includes a WebSocket server and a moving candlestick chart.
- The default `demo` feed is **simulated data** for testing the chart and server.
- It does **not** connect to Quotex yet. A broker adapter must be implemented and tested separately before any live broker data can appear.
- Never commit broker passwords, session cookies, API tokens, or a real `.env` file.

## Run locally

```bash
npm install
cp .env.example .env
npm start
```

Open `http://localhost:3000`.

## Environment

`DATA_MODE=demo` is the safe default. Do not change it to a live mode until a supported and authorized market-data connection has been implemented.

## Next development steps

1. Verify the demo chart and WebSocket connection.
2. Inspect the available broker API and its permitted data access.
3. Implement a separate, secure market-data adapter without exposing credentials to the browser.
4. Validate tick timestamps and build OHLC candles server-side.
