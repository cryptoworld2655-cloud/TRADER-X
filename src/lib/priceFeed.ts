export type Candle = { time: number; open: number; high: number; low: number; close: number };
export type Tick = { pair: string; price: number; time: number; mode: "simulated" | "api"; candle?: Candle };
export type Interval = "5s" | "15s" | "30s" | "1m" | "5m";

export interface PriceFeed {
  subscribe(pair: string, onTick: (tick: Tick) => void): () => void;
  getHistory(pair: string, interval: Interval): Promise<Candle[]>;
}

const intervalSeconds: Record<Interval, number> = { "5s": 5, "15s": 15, "30s": 30, "1m": 60, "5m": 300 };

function socketUrl() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
}

export const priceFeed: PriceFeed = {
  async getHistory(pair, interval) {
    const response = await fetch(`/api/history?pair=${encodeURIComponent(pair)}&interval=${interval}`);
    if (!response.ok) throw new Error("Market history is unavailable");
    const body = await response.json();
    return (body.candles ?? []) as Candle[];
  },
  subscribe(pair, onTick) {
    let socket: WebSocket | null = null;
    let retry: number | undefined;
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(`${socketUrl()}?pair=${encodeURIComponent(pair)}`);
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as Tick;
          if (message.pair === pair && typeof message.price === "number") onTick(message);
        } catch { /* Ignore malformed feed messages. */ }
      };
      socket.onclose = () => { if (!stopped) retry = window.setTimeout(connect, 1800); };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => {
      stopped = true;
      if (retry) window.clearTimeout(retry);
      socket?.close();
    };
  }
};

export { intervalSeconds };