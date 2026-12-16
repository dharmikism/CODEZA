"use client";

import { io, type Socket } from "socket.io-client";
import { useEffect, useState } from "react";
import type { ClientToServerEvents, ServerToClientEvents } from "@codeza/shared";

export type CodezaSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: CodezaSocket | null = null;

/** One socket per tab, authenticated with a fresh short-lived token on every (re)connect. */
export function getSocket(): CodezaSocket {
  if (socket) return socket;
  // Empty URL: the realtime server sits behind the same domain (production, /socket.io proxied).
  const url = process.env.NEXT_PUBLIC_REALTIME_URL;
  const opts: Parameters<typeof io>[1] = {
    transports: ["websocket"],
    reconnectionDelayMax: 4000,
    auth: (cb) => {
      fetch("/api/socket-token", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { token?: string } | null) => cb({ token: d?.token ?? "" }))
        .catch(() => cb({ token: "" }));
    },
  };
  socket = url ? io(url, opts) : io(opts);
  socket.on("connect_error", (err) => {
    // Middleware rejections are not retried automatically; retry slowly in case the token was just stale.
    if (err.message === "unauthorized") setTimeout(() => socket?.connect(), 5000);
  });
  return socket;
}

export function resetSocket() {
  socket?.disconnect();
  socket = null;
}

type AckResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Emits an event with an ack and turns `{ ok: false }` into a thrown Error. */
export function call<T>(emit: (ack: (r: AckResult<T>) => void) => void, timeoutMs = 30_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("The server did not respond")), timeoutMs);
    emit((r) => {
      clearTimeout(t);
      if (r.ok) resolve(r.data);
      else reject(new Error(r.error));
    });
  });
}

export function useSocketConnected(s: CodezaSocket | null) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!s) return;
    setConnected(s.connected);
    const on = () => setConnected(true);
    const off = () => setConnected(false);
    s.on("connect", on);
    s.on("disconnect", off);
    return () => {
      s.off("connect", on);
      s.off("disconnect", off);
    };
  }, [s]);
  return connected;
}
