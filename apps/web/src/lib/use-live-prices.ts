import { useEffect, useRef, useState } from "react";

export interface LivePrice {
  price: number;
  change24h: number | null;
  reserveUsd: number | null;
  updatedAt: number;
}

const WS_URL = (import.meta.env.VITE_APP_WS_URL as string | undefined)?.trim();

interface StreamMessage {
  c?: string;
  n?: string;
  ta?: string;
  p?: number;
  pp?: number;
  r?: number;
  t?: number;
}

export function useLivePrices(
  addresses: string[],
  getToken: () => Promise<string>,
  enabled = true,
) {
  const [prices, setPrices] = useState<Record<string, LivePrice>>({});
  const [connected, setConnected] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const addressesRef = useRef(addresses);
  addressesRef.current = addresses;
  const key = addresses.join(",");

  useEffect(() => {
    if (!enabled || !WS_URL || key === "") {
      setConnected(false);
      return;
    }
    let closed = false;
    let socket: WebSocket | null = null;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      if (closed) return;
      let token: string | null = null;
      try {
        token = await getToken();
      } catch {
        token = null;
      }
      if (!token || closed) {
        if (!closed) {
          timer = setTimeout(() => void connect(), 3000);
        }
        return;
      }
      const url = new URL(WS_URL);
      url.searchParams.set("token", token);
      url.searchParams.set("mints", addressesRef.current.join(","));
      socket = new WebSocket(url.toString());
      socket.onopen = () => {
        retry = 0;
          setConnected(true);
      };
      socket.onmessage = (event) => {
        let message: StreamMessage;
        try {
          message = JSON.parse(event.data) as StreamMessage;
        } catch {
          return;
        }
        if (
          message.c !== "G1" ||
          typeof message.ta !== "string" ||
          typeof message.p !== "number"
        ) {
          return;
        }
        const change =
          typeof message.pp === "number" ? message.pp : null;
        setPrices((previous) => ({
          ...previous,
          [message.ta as string]: {
            price: message.p as number,
            change24h: change,
            reserveUsd: typeof message.r === "number" ? message.r : null,
            updatedAt:
              typeof message.t === "number"
                ? message.t
                : Math.floor(Date.now() / 1000),
          },
        }));
        setUpdatedAt(Date.now());
      };
      socket.onclose = () => {
        setConnected(false);
        if (!closed) {
          const delay = Math.min(30000, 1000 * 2 ** retry++);
          timer = setTimeout(() => void connect(), delay);
        }
      };
      socket.onerror = () => {
        try {
          socket?.close();
        } catch {
          // already closed
        }
      };
    };

    void connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      try {
        socket?.close();
      } catch {
        // already closed
      }
      setConnected(false);
    };
  }, [key, getToken, enabled]);

  return { prices, connected, updatedAt };
}
