import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createChart, ColorType, CrosshairMode, type IChartApi, type ISeriesApi, type CandlestickData, type Time } from "lightweight-charts";
import { priceFeed, intervalSeconds, type Candle, type Interval, type Tick } from "./lib/priceFeed";

type MarketPair = { id: string; label: string; otc?: boolean; digits: number };
const livePairs: MarketPair[] = [
  { id: "EUR/USD", label: "EUR/USD", digits: 5 }, { id: "GBP/USD", label: "GBP/USD", digits: 5 },
  { id: "USD/JPY", label: "USD/JPY", digits: 3 }, { id: "AUD/USD", label: "AUD/USD", digits: 5 },
  { id: "USD/CAD", label: "USD/CAD", digits: 5 }, { id: "AUD/JPY", label: "AUD/JPY", digits: 3 },
  { id: "EUR/JPY", label: "EUR/JPY", digits: 3 }
];
const otcPairs: MarketPair[] = [
  { id: "EUR/USD (OTC)", label: "EUR/USD (OTC)", otc: true, digits: 5 },
  { id: "GBP/USD (OTC)", label: "GBP/USD (OTC)", otc: true, digits: 5 },
  { id: "USD/JPY (OTC)", label: "USD/JPY (OTC)", otc: true, digits: 3 },
  { id: "USD/BDT (OTC)", label: "USD/BDT (OTC)", otc: true, digits: 4 }
];
const intervals: Interval[] = ["5s", "15s", "30s", "1m", "5m"];
const fmt = (n: number, digits = 5) => n.toFixed(digits);
const readStore = (key: string, fallback: string[]) => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as string[] : fallback; } catch { return fallback; }
};

function ChartView({ candles, pair, interval, mode }: { candles: Candle[]; pair: MarketPair; interval: Interval; mode: string }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const chart = createChart(host.current, {
      width: host.current.clientWidth, height: host.current.clientHeight,
      layout: { background: { type: ColorType.Solid, color: "#0a1534" }, textColor: "#8197bd", fontFamily: "Inter, system-ui, sans-serif" },
      grid: { vertLines: { color: "#142448" }, horzLines: { color: "#142448" } },
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: "#22e3ff", labelBackgroundColor: "#12627b" }, horzLine: { color: "#22e3ff", labelBackgroundColor: "#12627b" } },
      rightPriceScale: { borderColor: "#20345c", scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { borderColor: "#20345c", timeVisible: true, secondsVisible: interval.endsWith("s") },
      handleScroll: true, handleScale: true
    });
    const series = chart.addCandlestickSeries({
      upColor: "#19d36a", downColor: "#ff3b4e", borderUpColor: "#19d36a", borderDownColor: "#ff3b4e",
      wickUpColor: "#19d36a", wickDownColor: "#ff3b4e", priceLineColor: "#22e3ff"
    });
    chartRef.current = chart; seriesRef.current = series;
    const observer = new ResizeObserver(() => chart.applyOptions({ width: host.current?.clientWidth ?? 0, height: host.current?.clientHeight ?? 0 }));
    observer.observe(host.current);
    return () => { observer.disconnect(); chart.remove(); chartRef.current = null; seriesRef.current = null; };
  }, [interval]);
  useEffect(() => {
    if (!seriesRef.current || !candles.length) return;
    const data: CandlestickData<Time>[] = candles.map(c => ({ time: c.time as Time, open: c.open, high: c.high, low: c.low, close: c.close }));
    seriesRef.current.setData(data);
    chartRef.current?.timeScale().fitContent();
  }, [candles]);
  return <div className="chart-wrap"><div ref={host} className="chart-host" /><div className="chart-watermark">TRADER <b>X</b></div><div className="sim-stamp"><span /> {mode === "api" ? "PROVIDER DATA" : "SIMULATED DATA"}</div></div>;
}

export default function App() {
  const [pair, setPair] = useState<MarketPair>(livePairs[3]);
  const [interval, setInterval] = useState<Interval>("1m");
  const [tab, setTab] = useState<"live" | "otc">("live");
  const [search, setSearch] = useState("");
  const [favourites, setFavourites] = useState<string[]>(() => readStore("tx-favs", ["EUR/USD"]));
  const [payouts, setPayouts] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem("tx-payouts") || "{}"); } catch { return {}; } });
  const [candles, setCandles] = useState<Candle[]>([]);
  const [tick, setTick] = useState<Tick | null>(null);
  const [feedState, setFeedState] = useState("CONNECTING");
  const [feedMode, setFeedMode] = useState("simulated");
  const [quotes, setQuotes] = useState<Record<string, { price: number; change: number; base: number }>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [priceFlash, setPriceFlash] = useState<"up" | "down" | "">("");
  const lastPrice = useRef<number | null>(null);
  const allPairs = tab === "live" ? livePairs : otcPairs;
  const activePairs = useMemo(() => allPairs.filter(p => p.label.toLowerCase().includes(search.toLowerCase())), [allPairs, search]);
  const priceDigits = pair.digits;
  const change = tick && candles.length ? ((tick.price - candles[0].open) / candles[0].open) * 100 : 0;

  useEffect(() => { fetch("/api/status").then(r => r.json()).then(s => setFeedMode(s.mode === "api" ? "api" : "simulated")).catch(() => setFeedMode("simulated")); }, []);
  useEffect(() => {
    const stops = allPairs.map(item => priceFeed.subscribe(item.id, next => setQuotes(previous => {
      const old = previous[item.id];
      const base = old?.base ?? next.price;
      return { ...previous, [item.id]: { price: next.price, change: base ? ((next.price - base) / base) * 100 : 0, base } as { price: number; change: number; base: number } };
    })));
    return () => stops.forEach(stop => stop());
  }, [tab]);
  useEffect(() => { localStorage.setItem("tx-favs", JSON.stringify(favourites)); }, [favourites]);
  useEffect(() => { localStorage.setItem("tx-payouts", JSON.stringify(payouts)); }, [payouts]);

  const onTick = useCallback((next: Tick) => {
    if (lastPrice.current !== null) setPriceFlash(next.price >= lastPrice.current ? "up" : "down");
    lastPrice.current = next.price;
    setTick(next);
    setFeedMode(next.mode === "api" ? "api" : "simulated");
    setFeedState("CONNECTED");
    const seconds = intervalSeconds[interval];
    const bucket = Math.floor(next.time / seconds) * seconds;
    setCandles(previous => {
      if (!previous.length) return previous;
      const copy = [...previous];
      const current = copy[copy.length - 1];
      if (current.time === bucket) {
        copy[copy.length - 1] = { ...current, high: Math.max(current.high, next.price), low: Math.min(current.low, next.price), close: next.price };
      } else if (bucket > current.time) {
        copy.push({ time: bucket, open: current.close, high: Math.max(current.close, next.price), low: Math.min(current.close, next.price), close: next.price });
        if (copy.length > 500) copy.shift();
      }
      return copy;
    });
  }, [interval]);

  useEffect(() => {
    let active = true;
    setTick(null); lastPrice.current = null; setCandles([]); setFeedState("CONNECTING");
    priceFeed.getHistory(pair.id, interval).then(data => { if (active) { setCandles(data); setFeedState("WAITING FOR TICKS"); } }).catch(() => setFeedState("HISTORY UNAVAILABLE"));
    const unsubscribe = priceFeed.subscribe(pair.id, onTick);
    return () => { active = false; unsubscribe(); };
  }, [pair, interval, onTick]);

  useEffect(() => {
    if (!priceFlash) return;
    const id = window.setTimeout(() => setPriceFlash(""), 360);
    return () => window.clearTimeout(id);
  }, [priceFlash]);

  const choosePair = (selected: MarketPair) => { setPair(selected); setSheetOpen(false); };
  const toggleFavourite = (id: string) => setFavourites(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  const pairPrice = tick?.price ?? candles[candles.length - 1]?.close;
  const currentCandle = candles[candles.length - 1];

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-mark">TX</div><div><strong>TRADER <span>X</span></strong><small>MARKET TERMINAL</small></div></div>
      <button className="mobile-pair" onClick={() => setSheetOpen(true)}><span>{pair.label}</span><b>⌄</b></button>
      <div className="top-market"><span className="top-pair">{pair.label}</span><strong className={priceFlash}>{pairPrice ? fmt(pairPrice, priceDigits) : "—"}</strong><small>{interval} chart</small></div>
      <div className="connection"><i /> <span>{feedState}</span></div>
    </header>

    <main className="workspace">
      <section className="chart-panel glass">
        <div className="chart-heading"><div><div className="eyebrow">MARKET OVERVIEW</div><h1>{pair.label}</h1><p>{pair.otc ? "OTC: broker-made price" : "Currency market"} · {interval} interval</p></div>
          <div className="headline-price"><strong className={priceFlash}>{pairPrice ? fmt(pairPrice, priceDigits) : "—"}</strong><span className={change >= 0 ? "positive" : "negative"}>{change >= 0 ? "+" : ""}{change.toFixed(3)}%</span></div>
        </div>
        <div className="chart-toolbar"><div className="tf-group">{intervals.map(value => <button key={value} className={interval === value ? "tf active" : "tf"} onClick={() => setInterval(value)}>{value}</button>)}</div><div className="chart-meta"><span className="source-dot" /> {feedMode === "api" ? "PROVIDER DATA" : "SIMULATED DATA"}</div></div>
        <div className="ohlc-row"><span>O <b>{currentCandle ? fmt(currentCandle.open, priceDigits) : "—"}</b></span><span>H <b>{currentCandle ? fmt(currentCandle.high, priceDigits) : "—"}</b></span><span>L <b>{currentCandle ? fmt(currentCandle.low, priceDigits) : "—"}</b></span><span>C <b>{currentCandle ? fmt(currentCandle.close, priceDigits) : "—"}</b></span></div>
        <ChartView candles={candles} pair={pair} interval={interval} mode={feedMode} />
        <div className="chart-bottom"><span>Crosshair enabled</span><span>Price scale · right</span><span>Time axis · bottom</span></div>
      </section>

      <aside className={sheetOpen ? "market-panel glass sheet-open" : "market-panel glass"}>
        <div className="sheet-handle" onClick={() => setSheetOpen(false)}><span /></div>
        <div className="panel-head"><div><div className="eyebrow">INSTRUMENTS</div><h2>Market watch</h2></div><button className="close-sheet" onClick={() => setSheetOpen(false)}>✕</button></div>
        <div className="market-tabs"><button className={tab === "live" ? "selected" : ""} onClick={() => setTab("live")}>Live market</button><button className={tab === "otc" ? "selected" : ""} onClick={() => setTab("otc")}>OTC</button></div>
        <label className="search-box"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search pairs..." /></label>
        <div className="pair-columns"><span>PAIR / PRICE</span><span>CHANGE</span><span>PAYOUT</span></div>
        <div className="pair-list">{activePairs.map(item => {
          const quote = quotes[item.id];
          const sample = item.id === pair.id ? pairPrice : quote?.price;
          const selected = item.id === pair.id;
          return <div key={item.id} className={selected ? "pair-row chosen" : "pair-row"}>
            <button className={favourites.includes(item.id) ? "star favourite" : "star"} onClick={() => toggleFavourite(item.id)} aria-label="Toggle favourite">★</button>
            <button className="pair-select" onClick={() => choosePair(item)}><strong>{item.label}</strong><small>{item.otc ? "OTC: broker-made price" : "Live market"}</small>{sample ? <em>{fmt(sample, item.digits)}</em> : null}</button>
            <span className={quote && quote.change >= 0 ? "change-cell positive" : "change-cell negative"}>{quote ? `${quote.change >= 0 ? "+" : ""}${quote.change.toFixed(2)}%` : "—"}</span>
            <input className="payout-input" inputMode="decimal" placeholder="—" aria-label={item.label + " payout"} value={payouts[item.id] ?? ""} onChange={e => setPayouts(old => ({ ...old, [item.id]: e.target.value }))} />
          </div>;
        })}{activePairs.length === 0 && <div className="empty-state">No pairs found</div>}</div>
        <div className="panel-foot">Payout is a manual note only. No payout values are supplied by TRADER X.</div>
      </aside>
    </main>
    {sheetOpen && <button className="sheet-backdrop" aria-label="Close market list" onClick={() => setSheetOpen(false)} />}
    <button className="mobile-market-button" onClick={() => setSheetOpen(true)}>☷ &nbsp; MARKET PAIRS <span>{pair.label}</span></button>
    <footer>For viewing only. Prices may differ from your broker. OTC prices are made by the broker. Trading can lose money.</footer>
  </div>;
}