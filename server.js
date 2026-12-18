import "dotenv/config";
import express from "express";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, WebSocket } from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const PORT = Number(process.env.PORT || 3000);
const MODE = (process.env.DATA_MODE || "simulated").toLowerCase();
const FEED_URL = (process.env.FEED_URL || "").replace(/\/$/,"");
const FEED_KEY = process.env.FEED_KEY || "";
const intervals = { "5s": 5, "15s": 15, "30s": 30, "1m": 60, "5m": 300 };
const basePrices = { "EUR/USD":1.0842,"GBP/USD":1.2714,"USD/JPY":149.82,"AUD/USD":0.6582,"USD/CAD":1.3621,"AUD/JPY":98.62,"EUR/JPY":162.48,"EUR/USD (OTC)":1.0848,"GBP/USD (OTC)":1.2722,"USD/JPY (OTC)":149.91,"USD/BDT (OTC)":109.65 };
const state = new Map();

function getState(pair) {
  if (!state.has(pair)) {
    const price = basePrices[pair] ?? 1.05;
    const now = Math.floor(Date.now()/1000);
    state.set(pair, { price, candles: Array.from({length:160},(_,i)=> {
      const time = now - (159-i)*60, open = price + (Math.random()-.5)*price*.001;
      const close = open + (Math.random()-.5)*price*.00035;
      return {time,open,high:Math.max(open,close)+price*.00008,low:Math.min(open,close)-price*.00008,close};
    }) });
  }
  return state.get(pair);
}
function authHeaders() { return FEED_KEY ? { Authorization: `Bearer ${FEED_KEY}`, "X-API-Key": FEED_KEY } : {}; }

app.get("/api/status", (_req,res) => res.json({
  app:"TRADER X", status:"online",
  mode: MODE === "api" && FEED_URL ? "api" : "simulated",
  feed: MODE === "api" && FEED_URL ? "provider-proxy-configured" : "simulated",
  credentialsInBrowser:false
}));

app.get("/api/history", async (req,res) => {
  const pair = String(req.query.pair || "EUR/USD");
  const interval = String(req.query.interval || "1m");
  if (!(interval in intervals)) return res.status(400).json({error:"Unsupported interval"});
  if (MODE === "api" && FEED_URL) {
    try {
      const upstream = await fetch(`${FEED_URL}/history?pair=${encodeURIComponent(pair)}&interval=${interval}`, { headers: authHeaders(), signal: AbortSignal.timeout(12000) });
      if (!upstream.ok) return res.status(502).json({error:"Market provider history request failed"});
      const payload = await upstream.json();
      const candles = Array.isArray(payload) ? payload : payload.candles;
      if (!Array.isArray(candles)) return res.status(502).json({error:"Provider history must return { candles: [...] }"});
      return res.json({candles:candles.slice(-500)});
    } catch { return res.status(502).json({error:"Market provider is unavailable"}); }
  }
  const step = intervals[interval], s = getState(pair);
  const now = Math.floor(Date.now()/step)*step;
  const candles = s.candles.slice(-160).map((c,i)=> {
    const time = now - (s.candles.length-1-i)*step;
    return {...c,time};
  });
  return res.json({candles});
});

server.on("upgrade", (request,socket,head) => {
  if (new URL(request.url,"http://localhost").pathname !== "/ws") return socket.destroy();
  wss.handleUpgrade(request,socket,head,ws => wss.emit("connection",ws,request));
});
wss.on("connection", (client,request) => {
  const pair = new URL(request.url,"http://localhost").searchParams.get("pair") || "EUR/USD";
  if (MODE === "api" && FEED_URL) {
    const upstreamBase = FEED_URL.replace(/^https:/,"wss:").replace(/^http:/,"ws:");
    const upstream = new WebSocket(upstreamBase + "/stream", { headers: authHeaders() });
    upstream.on("open",()=>upstream.send(JSON.stringify({action:"subscribe",pair})));
    upstream.on("message",data=>{ if(client.readyState===WebSocket.OPEN) client.send(data.toString()); });
    upstream.on("error",()=>{ if(client.readyState===WebSocket.OPEN) client.send(JSON.stringify({type:"error",message:"Provider stream unavailable"})); });
    client.on("close",()=>upstream.close());
    return;
  }
  const s = getState(pair);
  const sendTick = () => {
    if (client.readyState !== WebSocket.OPEN) return;
    const now = Math.floor(Date.now()/1000), move = (Math.random()-.498)*s.price*.000045;
    s.price = Math.max(.00001,s.price+move);
    const time = Math.floor(now/60)*60, current = s.candles[s.candles.length-1];
    let candle;
    if (current.time === time) {
      candle = {...current,high:Math.max(current.high,s.price),low:Math.min(current.low,s.price),close:s.price};
      s.candles[s.candles.length-1] = candle;
    } else {
      candle = {time,open:current.close,high:Math.max(current.close,s.price),low:Math.min(current.close,s.price),close:s.price};
      s.candles.push(candle); if(s.candles.length>500)s.candles.shift();
    }
    client.send(JSON.stringify({type:"tick",pair,price:s.price,time,mode:"simulated",candle}));
  };
  sendTick();
  const timer = setInterval(sendTick,1000);
  client.on("close",()=>clearInterval(timer));
});

const dist = path.join(__dirname,"dist");
app.use(express.static(dist));
app.get("*",(_req,res)=>res.sendFile(path.join(dist,"index.html")));
server.listen(PORT,"0.0.0.0",()=>console.log(`TRADER X on http://0.0.0.0:${PORT} | mode=${MODE} | feed=${FEED_URL ? "configured" : "simulated"}`));
