"use client";

import { useCallback, useEffect, useRef } from "react";
import type { AntiCheatEventDTO } from "@codeza/shared";
import type { CodezaSocket } from "./socket";

/** Inserts this large that are not pastes (e.g. drag-and-drop, IME tricks, extensions) are flagged. */
const LARGE_INSERT_CHARS = 120;

/**
 * Logs paste events, tab switches and window focus changes for a match and ships them to
 * the server in small batches. Logging only: nothing is blocked or penalised automatically.
 */
export function useAntiCheat(socket: CodezaSocket | null, matchId: string, active: boolean) {
  const buffer = useRef<AntiCheatEventDTO[]>([]);
  const lastPasteAt = useRef(0);

  const log = useCallback(
    (type: AntiCheatEventDTO["type"], data?: Record<string, unknown>) => {
      if (!active) return;
      buffer.current.push({ type, at: Date.now(), data });
    },
    [active],
  );

  useEffect(() => {
    if (!socket || !active) return;
    const flush = () => {
      while (buffer.current.length) {
        const events = buffer.current.splice(0, 100);
        socket.emit("anticheat:events", { matchId, events });
      }
    };
    const onVisibility = () => log(document.hidden ? "TAB_HIDDEN" : "TAB_VISIBLE");
    const onBlur = () => log("WINDOW_BLUR");
    const onFocus = () => log("WINDOW_FOCUS");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    const t = setInterval(flush, 3000);
    window.addEventListener("beforeunload", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("beforeunload", flush);
      clearInterval(t);
      flush();
    };
  }, [socket, matchId, active, log]);

  /** Call from Monaco's onDidPaste. */
  const onPaste = useCallback(
    (chars: number, lines: number) => {
      lastPasteAt.current = Date.now();
      log("PASTE", { chars, lines });
    },
    [log],
  );

  /** Call from Monaco's onDidChangeModelContent with the inserted text length. */
  const onInsert = useCallback(
    (chars: number) => {
      if (chars >= LARGE_INSERT_CHARS && Date.now() - lastPasteAt.current > 250) log("LARGE_INSERT", { chars });
    },
    [log],
  );

  /** Call right before the app itself replaces editor content (e.g. "Reset"), so it is not flagged. */
  const markProgrammatic = useCallback(() => {
    lastPasteAt.current = Date.now();
  }, []);

  return { onPaste, onInsert, markProgrammatic };
}
