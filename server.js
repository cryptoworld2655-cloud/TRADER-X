require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const { WebSocketServer } = require("ws");

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const PORT = Number(process.env.PORT || 3000);
const DATA_MODE = (process.env.DATA_MODE || "demo").toLowerCase();

app.use(express.static(path.join(__dirname, "public")));
app.get("/api/status", (_req, res) => {
  res.json({
    app: "TRADER X",
    status: "online",
    mode: DATA_MODE,
    feed: DATA_MODE === "demo" ? "simulated-preview" : "not-configured"
  });
});

function makeDemoCandle() {
  const now = Math.floor(Date.now() / 1000);
  const time = now - (now % 60);
  const base = 1.0800 + Math.sin(now / 19) * 0.0015;
  const open = base + (Math.random() - 0.5) * 0.0005;
  const close = open + (Math.random() - 0.5) * 0.0007;
  return {
    time,
    open,
    high: Math.max(open, close) + Math.random() * 0.0002,
    low: Math.min(open, close) - Math.random() * 0.0002,
    close
  };
}

let candle = makeDemoCandle();
let lastMinute = candle.time;
const history = [];
for (let i = 79; i >= 0; i--) {
  const t = candle.time - i * 60;
  const p = 1.08 + Math.sin(t / 350) * 0.001 + (Math.random() - 0.5) * 0.0004;
  history.push({ time: t, open: p, high: p + 0.0003, low: p - 0.0003, close: p + (Math.random() - 0.5) * 0.0004 });
}
candle = history[history.length - 1];

wss.on("connection", (socket) => {
  socket.send(JSON.stringify({ type: "history", candles: history }));
});

setInterval(() => {
  if (DATA_MODE !== "demo") return;
  const now = Math.floor(Date.now() / 1000);
  const minute = now - (now % 60);
  if (minute !== lastMinute) {
    candle = { time: minute, open: candle.close, high: candle.close, low: candle.close, close: candle.close };
    lastMinute = minute;
    history.push(candle);
    if (history.length > 500) history.shift();
  }
  const move = (Math.random() - 0.5) * 0.00012;
  const price = Math.max(0.5, candle.close + move);
  candle = {
    ...candle,
    high: Math.max(candle.high, price),
    low: Math.min(candle.low, price),
    close: price
  };
  const message = JSON.stringify({
    type: "tick",
    mode: "demo",
    price,
    time: now,
    candle
  });
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(message);
  }
}, 1000);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`TRADER X server running on http://0.0.0.0:${PORT}`);
  console.log(`Data mode: ${DATA_MODE} (demo mode is simulated, not Quotex data)`);
});
