# TRADER X

Mobile-first React + TypeScript + Tailwind market-viewing dashboard using Lightweight Charts.

## Run in Termux / local development

```bash
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://127.0.0.1:5173`). The API/WebSocket server runs on port 3000.

## Production build

```bash
npm install
npm run build
npm start
```

Then open `http://127.0.0.1:3000`.

## Feed configuration

Default mode is **simulated**. The interface visibly labels this as SIMULATED DATA. No broker prices are represented as live prices.

The browser uses the one data-layer contract in `src/lib/priceFeed.ts`: `subscribe(pair, onTick)` and `getHistory(pair, interval)`.

The server owns provider credentials. Set server-side environment variables:
- `DATA_MODE=api`
- `FEED_URL=https://provider.example/api`
- `FEED_KEY=your-secret-key`

Provider contract:
- REST: `GET {FEED_URL}/history?pair=EUR%2FUSD&interval=1m`, returning `{ "candles": [{ "time": 1730000000, "open": 1.08, "high": 1.09, "low": 1.07, "close": 1.085 }] }`
- WebSocket: `{FEED_URL}/stream` (https becomes wss), accepting `{"action":"subscribe","pair":"EUR/USD"}` and sending normalized JSON ticks `{"type":"tick","pair":"EUR/USD","price":1.08,"time":1730000000,"mode":"api"}`.

Changing environment variables alone works only when the selected provider implements this normalized contract. Otherwise its server-side adapter must be adjusted. Never put `FEED_KEY` in a `VITE_*` variable or commit `.env`.

## Included

- Pair and timeframe switching, search, favourites, manual payout notes.
- Mobile bottom-sheet pair list and desktop side panel.
- OTC pairs labelled "OTC: broker-made price".
- Blank payout fields; no payout values are invented.
- No trading signals or prediction claims.
- Current default feed is simulated only, not Quotex data.
