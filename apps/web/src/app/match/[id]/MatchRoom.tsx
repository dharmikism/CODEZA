"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OnMount } from "@monaco-editor/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  FINAL_VERDICTS,
  VERDICT_LABEL,
  type MatchResultDTO,
  type MatchStateDTO,
  type OpponentStatusDTO,
  type RematchStatusDTO,
  type SampleRunDTO,
  type SubmissionDTO,
  type Verdict,
} from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { call, getSocket, useSocketConnected, type CodezaSocket } from "@/lib/socket";
import { useAntiCheat } from "@/lib/useAntiCheat";
import { errorLocation, lineRefs } from "@/lib/pyErrors";
import { isOwnText, PASTE_BLOCKED_TEXT } from "@/lib/pasteGuard";
import { playMatchFound, unlockSound } from "@/lib/sound";
import { ResultOverlay, rematchClosedText } from "./ResultOverlay";

const Editor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-faint">Loading editor…</div>,
});

const draftKey = (matchId: string) => `codeza:draft:${matchId}`;

export function MatchRoom({ matchId, userId }: { matchId: string; userId: string }) {
  const router = useRouter();
  const [socket, setSocket] = useState<CodezaSocket | null>(null);
  const connected = useSocketConnected(socket);
  const [state, setState] = useState<MatchStateDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [opp, setOpp] = useState<OpponentStatusDTO | null>(null);
  const [subs, setSubs] = useState<SubmissionDTO[]>([]);
  const [result, setResult] = useState<MatchResultDTO | null>(null);
  const [showResult, setShowResult] = useState(true);
  const [rematch, setRematch] = useState<RematchStatusDTO | null>(null);
  /** Initial editor text. After mount Monaco owns the content (uncontrolled); codeRef mirrors it. */
  const [initialCode, setInitialCode] = useState<string | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);
  const [run, setRun] = useState<SampleRunDTO | null>(null);
  const [panel, setPanel] = useState<Panel>("run");
  /** Narrow windows (e.g. two side by side) show one pane at a time. */
  const [narrowView, setNarrowView] = useState<"problem" | "code">("problem");
  const [customInput, setCustomInput] = useState<string | null>(null);
  const [customRun, setCustomRun] = useState<SampleRunDTO | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [toast, setToast] = useState<{ text: string; tone: "bad" | "info" } | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const lastActivity = useRef(0);
  const lastDraft = useRef(0);
  const codeRef = useRef<string>("");

  const live = state?.status === "ACTIVE" && !result;
  const antiCheat = useAntiCheat(socket, matchId, !!live);

  // Screen-reader announcements: an always-present polite live region; new lines are read as they are added.
  const [announcements, setAnnouncements] = useState<{ id: number; text: string }[]>([]);
  const announceId = useRef(0);
  const announce = useCallback((text: string) => {
    const id = ++announceId.current;
    setAnnouncements((xs) => [...xs.slice(-2), { id, text }]);
  }, []);

  const notify = useCallback((text: string, tone: "bad" | "info" = "bad") => {
    announce(text);
    setToast({ text, tone });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 4000);
  }, [announce]);

  /** Underlines the line a Python error points at (or clears the mark when there is none). */
  const markError = useCallback((text: string | null | undefined) => {
    const ed = editorRef.current;
    const monaco = monacoRef.current;
    const model = ed?.getModel();
    if (!ed || !monaco || !model) return;
    const loc = errorLocation(text, model.getLineCount());
    monaco.editor.setModelMarkers(
      model,
      "codeza",
      loc
        ? [{
            severity: monaco.MarkerSeverity.Error,
            message: loc.message,
            startLineNumber: loc.line,
            startColumn: model.getLineFirstNonWhitespaceColumn(loc.line) || 1,
            endLineNumber: loc.line,
            endColumn: model.getLineMaxColumn(loc.line),
          }]
        : [],
    );
  }, []);

  const jumpToLine = useCallback((line: number) => {
    const ed = editorRef.current;
    const model = ed?.getModel();
    if (!ed || !model) return;
    const n = Math.max(1, Math.min(line, model.getLineCount()));
    setNarrowView("code");
    ed.revealLineInCenter(n);
    ed.setPosition({ lineNumber: n, column: model.getLineFirstNonWhitespaceColumn(n) || 1 });
    ed.focus();
  }, []);

  // Connect, join (and re-join after every reconnect), subscribe to match events.
  useEffect(() => {
    const s = getSocket();
    setSocket(s);
    const join = () => {
      call<MatchStateDTO>((ack) => s.emit("match:join", matchId, ack))
        .then((st) => {
          setState(st);
          setOpp(st.opponentStatus);
          setSubs(st.mySubmissions);
          setResult(st.result);
          setClockOffset(st.serverNow - Date.now());
          setInitialCode((prev) => {
            if (prev !== null) return prev;
            const saved = typeof window !== "undefined" ? localStorage.getItem(draftKey(matchId)) : null;
            const initial = saved ?? st.myDraft ?? st.problem.starterCode;
            codeRef.current = initial;
            return initial;
          });
          setLoadError(null);
        })
        .catch((e: Error) => setLoadError(e.message));
    };
    const onSubmission = (sub: SubmissionDTO) => {
      setSubs((xs) => (xs.some((x) => x.id === sub.id) ? xs.map((x) => (x.id === sub.id ? sub : x)) : [...xs, sub]));
      setPanel("subs");
      if (sub.verdict === "COMPILE_ERROR") markError(sub.message);
      if (FINAL_VERDICTS.includes(sub.verdict)) {
        announce(`Your submission: ${VERDICT_LABEL[sub.verdict]}, ${sub.passed} of ${sub.total} tests passed.`);
      }
    };
    const onEnd = (r: MatchResultDTO) => {
      setResult(r);
      setShowResult(true);
      setState((st) => (st ? { ...st, status: r.endReason === "ABORTED" ? "ABORTED" : "FINISHED" } : st));
      localStorage.removeItem(draftKey(matchId));
      router.refresh(); // re-render the server nav with the new rating
    };
    const onNotice = ({ message }: { message: string }) => notify(message, "info");
    const onRematch = (r: RematchStatusDTO) => {
      if (r.matchId !== matchId) return;
      setRematch(r);
      if (r.state === "offered") setShowResult(true);
    };
    // A new match for this player (a rematch, or a live match while viewing an old one): go there.
    const onFound = ({ matchId: next }: { matchId: string }) => {
      if (next === matchId) return;
      playMatchFound();
      router.push(`/match/${next}`);
    };

    if (s.connected) join();
    s.on("connect", join);
    s.on("match:opponent", setOpp);
    s.on("match:submission", onSubmission);
    s.on("match:end", onEnd);
    s.on("match:notice", onNotice);
    s.on("match:rematch", onRematch);
    s.on("match:found", onFound);
    return () => {
      s.emit("match:leave", matchId);
      s.off("connect", join);
      s.off("match:opponent", setOpp);
      s.off("match:submission", onSubmission);
      s.off("match:end", onEnd);
      s.off("match:notice", onNotice);
      s.off("match:rematch", onRematch);
      s.off("match:found", onFound);
    };
  }, [matchId, notify, announce, router, markError]);

  // Announce what the opponent does (not typing activity: too chatty).
  const prevOpp = useRef<OpponentStatusDTO | null>(null);
  useEffect(() => {
    const prev = prevOpp.current;
    prevOpp.current = opp;
    if (!prev || !opp || result) return;
    if (!prev.joined && opp.joined) announce("Your opponent joined the match.");
    else if (prev.joined && prev.connected && !opp.connected) announce("Your opponent disconnected.");
    else if (prev.joined && !prev.connected && opp.connected) announce("Your opponent reconnected.");
    if (opp.submissions > prev.submissions) announce("Your opponent submitted.");
    if (opp.solved && !prev.solved) announce("Your opponent passed every hidden test.");
    else if (opp.lastVerdict && opp.lastVerdict !== prev.lastVerdict && FINAL_VERDICTS.includes(opp.lastVerdict)) {
      announce(`Opponent's submission: ${VERDICT_LABEL[opp.lastVerdict]}.`);
    }
  }, [opp, result, announce]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const onChange = useCallback(
    (value: string | undefined) => {
      const v = value ?? "";
      codeRef.current = v;
      localStorage.setItem(draftKey(matchId), v);
      if (!socket || !live) return;
      const t = Date.now();
      if (t - lastActivity.current > 1000) {
        lastActivity.current = t;
        socket.emit("match:activity", { matchId, typing: true });
      }
      if (t - lastDraft.current > 4000) {
        lastDraft.current = t;
        socket.emit("match:draft", { matchId, code: v });
      }
    },
    [socket, live, matchId],
  );

  const runSamples = useCallback(async () => {
    if (!socket || !live || busy) return;
    setBusy("run");
    setPanel("run");
    markError(null);
    try {
      const r = await call<SampleRunDTO>((ack) => socket.emit("match:run", { matchId, code: codeRef.current }, ack), 60_000);
      setRun(r);
      markError(r.compileError ?? r.tests.find((t) => t.verdict === "RUNTIME_ERROR")?.stderr);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [socket, live, busy, matchId, notify, markError]);

  const runCustom = useCallback(async () => {
    if (!socket || !live || busy || !state) return;
    setBusy("custom");
    setPanel("custom");
    const input = customInput ?? state.problem.samples[0]?.input ?? "";
    markError(null);
    try {
      const r = await call<SampleRunDTO>((ack) => socket.emit("match:run", { matchId, code: codeRef.current, input }, ack), 60_000);
      setCustomRun(r);
      markError(r.compileError ?? r.tests.find((t) => t.verdict === "RUNTIME_ERROR")?.stderr);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [socket, live, busy, state, customInput, matchId, notify, markError]);

  const pending = subs.some((s) => s.verdict === "QUEUED" || s.verdict === "RUNNING");
  const solved = subs.some((s) => s.verdict === "ACCEPTED");

  const submit = useCallback(async () => {
    // Same guards as the Submit button, so the keyboard shortcut can't bypass them.
    if (!socket || !live || busy || pending || solved) return;
    setBusy("submit");
    setPanel("subs");
    markError(null);
    try {
      const sub = await call<SubmissionDTO>((ack) => socket.emit("match:submit", { matchId, code: codeRef.current }, ack));
      setSubs((xs) => (xs.some((x) => x.id === sub.id) ? xs : [...xs, sub]));
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [socket, live, busy, pending, solved, matchId, notify]);

  const forfeit = useCallback(async () => {
    if (!socket || !live) return;
    if (!confirm("Forfeit this match? It counts as a loss.")) return;
    await call((ack) => socket.emit("match:forfeit", matchId, ack)).catch((e: Error) => notify(e.message));
  }, [socket, live, matchId, notify]);

  // Keyboard shortcuts outside the editor too.
  const actions = useRef({ runSamples, submit });
  actions.current = { runSamples, submit };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== "Enter") return;
      e.preventDefault();
      if (e.shiftKey) void actions.current.submit();
      else void actions.current.runSamples();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onMount = useCallback<OnMount>(
    (ed, monaco) => {
      editorRef.current = ed;
      monacoRef.current = monaco;
      // Monaco handles Ctrl+Enter itself, so the window listener never sees it while typing.
      ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => void actions.current.runSamples());
      ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => void actions.current.submit());
      // No pasting from outside the editor: only text copied or cut from your own code may go back in.
      let copiedFrom = ""; // the code as it was when the player last copied or cut
      let checked = false; // the paste in progress already passed the clipboard check below
      const codeNow = () => ed.getModel()?.getValue() ?? "";
      const remember = () => {
        copiedFrom = codeNow();
      };
      const onDomPaste = (e: ClipboardEvent) => {
        if (isOwnText(e.clipboardData?.getData("text/plain") ?? "", [copiedFrom, codeNow()])) {
          checked = true;
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        notify(PASTE_BLOCKED_TEXT, "info");
      };
      const onDrop = (e: DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        notify(PASTE_BLOCKED_TEXT, "info");
      };
      const dom = ed.getDomNode();
      const listeners = [
        ["copy", remember],
        ["cut", remember],
        ["paste", onDomPaste],
        ["drop", onDrop],
      ] as [string, EventListener][];
      for (const [type, fn] of listeners) dom?.addEventListener(type, fn, true);
      ed.onDidDispose(() => {
        for (const [type, fn] of listeners) dom?.removeEventListener(type, fn, true);
      });
      ed.onDidPaste((e) => {
        const text = ed.getModel()?.getValueInRange(e.range) ?? "";
        const passed = checked;
        checked = false;
        if (!passed && !isOwnText(text, [copiedFrom])) {
          // A paste that skipped the clipboard event (the right-click menu, an extension): take it back out.
          setTimeout(() => ed.trigger("paste-guard", "undo", null), 0);
          notify(PASTE_BLOCKED_TEXT, "info");
          return;
        }
        antiCheat.onPaste(text.length, text.split("\n").length);
      });
      ed.onDidChangeModelContent((e) => {
        for (const c of e.changes) antiCheat.onInsert(c.text.length);
      });
      ed.focus();
    },
    [antiCheat, notify],
  );

  const remainingMs = state ? Math.max(0, state.endsAt - (now + clockOffset)) : 0;

  // Tab title: live countdown, or the outcome (useful when the match tab is in the background).
  const me = result?.players.find((p) => p.userId === userId);
  const secsLeft = Math.ceil(remainingMs / 1000);
  const title = !state
    ? "Match · Codeza"
    : result
      ? `${result.endReason === "ABORTED" ? "Aborted" : me?.result === "WIN" ? "🏆 Victory" : me?.result === "LOSS" ? "Defeat" : "Draw"} · Codeza`
      : `${Math.floor(secsLeft / 60)}:${String(secsLeft % 60).padStart(2, "0")} · ${state.problem.title}`;
  useEffect(() => {
    document.title = title;
  }, [title]);

  // Rematch offers, spoken.
  const oppName = state?.opponent.username ?? "Your opponent";
  useEffect(() => {
    if (!rematch) return;
    if (rematch.state === "offered") announce(`${oppName} wants a rematch.`);
    else if (rematch.state === "starting") announce("Rematch starting.");
    else if (rematch.state === "closed") announce(rematchClosedText(rematch.reason, oppName));
  }, [rematch, oppName, announce]);

  const requestRematch = useCallback(async () => {
    if (!socket) return;
    unlockSound();
    try {
      setRematch(await call<RematchStatusDTO>((ack) => socket.emit("match:rematch", matchId, ack)));
    } catch (e) {
      notify((e as Error).message);
    }
  }, [socket, matchId, notify]);
  const declineRematch = useCallback(() => {
    socket?.emit("match:rematch-decline", matchId);
  }, [socket, matchId]);

  // Spoken time checkpoints.
  const prevSecs = useRef<number | null>(null);
  useEffect(() => {
    if (!live) return;
    const prev = prevSecs.current;
    prevSecs.current = secsLeft;
    if (prev === null) return;
    for (const [at, text] of [[300, "5 minutes left."], [60, "1 minute left."], [10, "10 seconds left."]] as const) {
      if (prev > at && secsLeft <= at) announce(text);
    }
  }, [secsLeft, live, announce]);


  if (loadError && !state) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-lg font-medium">Can&apos;t open this match</p>
        <p className="mt-2 text-sm text-muted">{loadError}</p>
        <Link href="/play" className="mt-6 inline-block rounded-lg bg-accent px-5 py-2.5 font-medium text-accent-ink">
          Back to play
        </Link>
      </main>
    );
  }
  if (!state || initialCode === null) {
    return <main className="grid h-[calc(100vh-3.5rem)] place-items-center text-sm text-muted">{connected ? "Joining match…" : "Connecting…"}</main>;
  }

  return (
    <main className="flex h-[calc(100vh-3.5rem)] flex-col">
      <TopBar
        state={state}
        opp={opp}
        remainingMs={remainingMs}
        live={!!live}
        connected={connected}
        mySubs={subs.length}
        solved={solved}
        onForfeit={forfeit}
        result={result}
        onShowResult={() => setShowResult(true)}
      />
      <div className="flex border-b border-line bg-surface md:hidden">
        {(["problem", "code"] as const).map((v) => (
          <button
            key={v}
            onClick={() => setNarrowView(v)}
            className={`flex-1 border-b-2 py-2 text-sm capitalize ${narrowView === v ? "border-accent text-ink" : "border-transparent text-muted"}`}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(320px,38%)_1fr]">
        <div className={`min-h-0 ${narrowView === "problem" ? "grid" : "hidden"} md:grid`}>
          <ProblemPanel state={state} />
        </div>
        <section className={`min-h-0 flex-col md:border-l md:border-line ${narrowView === "code" ? "flex" : "hidden"} md:flex`}>
          <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
            <span className="rounded bg-surface-2 px-2 py-1 font-mono text-xs text-muted">Python 3.12</span>
            <button
              className="rounded px-2 py-1 text-xs text-faint hover:text-ink disabled:opacity-40"
              disabled={!live}
              onClick={() => {
                if (confirm("Replace your code with the starter template?")) {
                  const ed = editorRef.current;
                  const model = ed?.getModel();
                  if (ed && model) {
                    antiCheat.markProgrammatic();
                    ed.executeEdits("reset", [{ range: model.getFullModelRange(), text: state.problem.starterCode }]);
                  }
                }
              }}
            >
              Reset
            </button>
            <span className="ml-auto hidden text-xs text-faint lg:inline">Ctrl+Enter run · Ctrl+Shift+Enter submit</span>
            <button
              onClick={runSamples}
              disabled={!live || !!busy}
              className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-40"
            >
              {busy === "run" ? "Running…" : "Run samples"}
            </button>
            <button
              onClick={submit}
              disabled={!live || !!busy || pending || solved}
              className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-40"
            >
              {pending ? "Judging…" : solved ? "Solved" : "Submit"}
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <Editor
              language="python"
              theme="codeza"
              beforeMount={(monaco) =>
                monaco.editor.defineTheme("codeza", {
                  base: "vs-dark",
                  inherit: true,
                  rules: [],
                  colors: {
                    "editor.background": "#0b0b0c",
                    "editor.lineHighlightBackground": "#ffffff08",
                    "editor.lineHighlightBorder": "#00000000",
                    "editorLineNumber.foreground": "#4b4b52",
                    "editorLineNumber.activeForeground": "#a1a1aa",
                    "editorIndentGuide.background1": "#232326",
                  },
                })
              }
              defaultValue={initialCode}
              path={`match-${matchId}.py`}
              onChange={onChange}
              onMount={onMount}
              options={{
                fontSize: 14,
                fontFamily: "var(--font-mono-face), monospace",
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                tabSize: 4,
                readOnly: !live,
                automaticLayout: true,
                padding: { top: 12 },
                dropIntoEditor: { enabled: false },
              }}
            />
          </div>
          <OutputPanel
            panel={panel}
            setPanel={setPanel}
            run={run}
            subs={subs}
            busy={busy}
            live={!!live}
            customInput={customInput ?? state.problem.samples[0]?.input ?? ""}
            setCustomInput={setCustomInput}
            customRun={customRun}
            onRunCustom={runCustom}
            sampleCount={state.problem.samples.length}
            onJump={jumpToLine}
          />
        </section>
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        {announcements.map((a) => (
          <p key={a.id}>{a.text}</p>
        ))}
      </div>
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border px-4 py-2.5 text-sm shadow-xl ${
            toast.tone === "bad" ? "border-bad/40 bg-[#2a1214] text-bad" : "border-info/40 bg-[#0f1d2a] text-info"
          }`}
        >
          {toast.text}
        </div>
      )}
      {result && showResult && (
        <ResultOverlay
          result={result}
          userId={userId}
          matchId={matchId}
          onClose={() => setShowResult(false)}
          rematch={rematch}
          opponentName={oppName}
          onRematch={requestRematch}
          onDeclineRematch={declineRematch}
          serverNow={now + clockOffset}
        />
      )}
    </main>
  );
}

// ───────────────────────────── top bar ─────────────────────────────

function TopBar(props: {
  state: MatchStateDTO;
  opp: OpponentStatusDTO | null;
  remainingMs: number;
  live: boolean;
  connected: boolean;
  mySubs: number;
  solved: boolean;
  result: MatchResultDTO | null;
  onForfeit: () => void;
  onShowResult: () => void;
}) {
  const { state, opp, remainingMs, live } = props;
  const secs = Math.ceil(remainingMs / 1000);
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");
  const urgent = live && secs <= 60;
  const total = opp?.total || 1;

  // Once the match is over, show each player's new letter and rating (with the change).
  const after = (userId: string, fallback: { tier: string; rating: number }) => {
    const r = props.result?.players.find((p) => p.userId === userId);
    if (!r || props.result?.endReason === "ABORTED") return { ...fallback, delta: null as number | null };
    return { tier: r.tierAfter, rating: r.ratingAfter, delta: Math.round(r.ratingAfter - r.ratingBefore) };
  };
  const meNow = after(state.me.userId, state.me);
  const oppNow = after(state.opponent.userId, state.opponent);
  const deltaText = (d: number | null) =>
    d === null ? null : <span className={d > 0 ? "text-good" : d < 0 ? "text-bad" : "text-faint"}> ({d > 0 ? "+" : d < 0 ? "−" : "±"}{Math.abs(d)})</span>;

  return (
    <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-line bg-surface px-4 py-2.5">
      {/* You on the left in orange, your rival on the right in blue. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-accent/70 via-transparent to-rival/70" />
      <div className="flex min-w-0 items-center gap-3">
        <TierBadge tier={meNow.tier} />
        <div className="min-w-0">
          <p className="truncate font-medium">
            {state.me.username} <span className="text-xs font-normal text-accent">you</span>
          </p>
          <p className="text-xs text-muted">
            {Math.round(meNow.rating)}
            {deltaText(meNow.delta)} · {props.mySubs} submission{props.mySubs === 1 ? "" : "s"}
            {props.solved && <span className="ml-1 text-good">· solved</span>}
          </p>
        </div>
        {!props.connected && <span className="rounded bg-warn/15 px-2 py-0.5 text-xs text-warn">reconnecting…</span>}
      </div>

      <div className="text-center">
        {live ? (
          <p className={`font-display text-3xl font-bold tabular-nums ${urgent ? "animate-pulse text-bad" : ""}`}>
            {mm}:{ss}
          </p>
        ) : (
          <button onClick={props.onShowResult} className="rounded-md bg-surface-2 px-3 py-1.5 text-sm font-medium hover:bg-line">
            {props.result ? "Match over · see result" : "Match over"}
          </button>
        )}
        {live && (
          <button onClick={props.onForfeit} className="text-[11px] text-faint hover:text-bad">
            forfeit
          </button>
        )}
      </div>

      <div className="flex min-w-0 items-center justify-end gap-3">
        <div className="min-w-0 text-right">
          <p className="truncate font-medium">
            {state.opponent.username}
            {oppNow.delta !== null && (
              <span className="ml-1 font-mono text-xs font-normal text-muted">
                {Math.round(oppNow.rating)}
                {deltaText(oppNow.delta)}
              </span>
            )}
          </p>
          <p className="text-xs text-muted">
            <OpponentActivity opp={opp} /> · {opp?.submissions ?? 0} sub{opp?.submissions === 1 ? "" : "s"}
          </p>
          <div className="mt-1 ml-auto h-1 w-36 overflow-hidden rounded-full bg-surface-2" title="Most hidden tests passed in one submission">
            <div
              className={`h-full rounded-full ${opp?.solved ? "bg-good" : "bg-rival"}`}
              style={{ width: `${((opp?.bestPassed ?? 0) / total) * 100}%` }}
            />
          </div>
        </div>
        <div className="relative">
          <TierBadge tier={oppNow.tier} />
          <span
            className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${opp?.connected ? "bg-good" : "bg-faint"}`}
            title={opp?.connected ? "online" : "offline"}
          />
        </div>
      </div>
    </div>
  );
}

function OpponentActivity({ opp }: { opp: OpponentStatusDTO | null }) {
  if (!opp) return <span>…</span>;
  if (opp.solved) return <span className="text-good">solved</span>;
  if (!opp.joined) return <span className="text-muted">opening the match…</span>;
  if (!opp.connected) return <span className="text-warn">offline</span>;
  const label = { idle: "thinking", typing: "typing…", running: "running samples", judging: "judging submission" }[opp.activity];
  const tone = opp.activity === "judging" ? "text-info" : opp.activity === "idle" ? "text-muted" : "text-ink";
  return (
    <span className={tone}>
      {label}
      {opp.lastVerdict && opp.activity !== "judging" && <span className="text-faint"> · last: {VERDICT_LABEL[opp.lastVerdict].toLowerCase()}</span>}
    </span>
  );
}

// ───────────────────────────── problem ─────────────────────────────

function ProblemPanel({ state }: { state: MatchStateDTO }) {
  const p = state.problem;
  return (
    <section className="min-h-0 overflow-y-auto px-6 py-5">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-xl font-semibold">{p.title}</h1>
        <span className="mt-1 flex gap-0.5" title={`Difficulty ${p.difficulty}/5`}>
          {[1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`h-1.5 w-3 rounded-full ${i <= p.difficulty ? "bg-accent" : "bg-surface-2"}`} />
          ))}
        </span>
      </div>
      <p className="mt-1 font-mono text-xs text-faint">
        time {p.timeLimitMs / 1000}s / test · memory {p.memoryLimitMb} MB · stdin → stdout
      </p>
      <div className="statement mt-3 text-[15px]">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{p.statement}</ReactMarkdown>
      </div>
      <h3 className="mt-6 mb-2 text-xs font-medium text-muted">Examples</h3>
      <div className="space-y-3">
        {p.samples.map((s, i) => (
          <div key={i} className="grid grid-cols-2 gap-2">
            <IOBlock label={`Input ${i + 1}`} text={s.input} />
            <IOBlock label="Output" text={s.expected} />
          </div>
        ))}
      </div>
    </section>
  );
}

function IOBlock({ label, text, tone }: { label: string; text: string; tone?: "good" | "bad" }) {
  const border = tone === "good" ? "border-good/40" : tone === "bad" ? "border-bad/40" : "border-line";
  return (
    <div className={`min-w-0 rounded-lg border ${border} bg-surface`}>
      <p className="border-b border-line px-3 py-1 text-[11px] text-faint">{label}</p>
      <pre className="max-h-48 overflow-auto px-3 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all">
        {text.length > 2000 ? text.slice(0, 2000) + "\n…" : text || <span className="text-faint">(empty)</span>}
      </pre>
    </div>
  );
}

// ───────────────────────────── output ─────────────────────────────

const VERDICT_TONE: Record<Verdict, string> = {
  QUEUED: "text-muted",
  RUNNING: "text-info",
  ACCEPTED: "text-good",
  WRONG_ANSWER: "text-bad",
  TIME_LIMIT: "text-warn",
  MEMORY_LIMIT: "text-warn",
  RUNTIME_ERROR: "text-bad",
  COMPILE_ERROR: "text-bad",
  INTERNAL_ERROR: "text-muted",
};

type Panel = "run" | "custom" | "subs";
type Busy = "run" | "custom" | "submit" | null;

function OutputPanel(props: {
  panel: Panel;
  setPanel: (p: Panel) => void;
  run: SampleRunDTO | null;
  subs: SubmissionDTO[];
  busy: Busy;
  live: boolean;
  customInput: string;
  setCustomInput: (s: string) => void;
  customRun: SampleRunDTO | null;
  onRunCustom: () => void;
  /** Tests 1..sampleCount are the visible examples (judging runs them first). */
  sampleCount: number;
  onJump: (line: number) => void;
}) {
  const { panel, setPanel, run, subs } = props;
  const failedLabel = (n: number) => (n <= props.sampleCount ? `failed on example ${n}` : `failed on hidden test ${n - props.sampleCount}`);
  const sorted = useMemo(() => [...subs].sort((a, b) => b.submittedAt - a.submittedAt), [subs]);
  const tab = (id: Panel, label: string) => (
    <button
      onClick={() => setPanel(id)}
      className={`border-b-2 px-3 py-2 text-sm ${panel === id ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex h-60 shrink-0 flex-col border-t border-line bg-surface">
      <div className="flex border-b border-line px-2">
        {tab("run", "Sample run")}
        {tab("custom", "Custom input")}
        {tab("subs", `Submissions${subs.length ? ` (${subs.length})` : ""}`)}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {panel === "custom" ? (
          <CustomRun {...props} />
        ) : panel === "run" ? (
          props.busy === "run" ? (
            <p className="text-sm text-muted">Running your code on the examples…</p>
          ) : !run ? (
            <p className="text-sm text-faint">Run your code against the examples. Sample runs are free and don&apos;t count as submissions.</p>
          ) : run.compileError ? (
            <pre className="font-mono text-sm whitespace-pre-wrap text-bad"><ErrorText text={run.compileError} onJump={props.onJump} /></pre>
          ) : (
            <div className="space-y-3">
              {run.tests.map((t) => (
                <div key={t.index}>
                  <p className="mb-1.5 text-sm">
                    <span className="text-muted">Example {t.index}: </span>
                    <span className={VERDICT_TONE[t.verdict]}>{VERDICT_LABEL[t.verdict]}</span>
                    <span className="ml-2 font-mono text-xs text-faint">{t.cpuMs} ms</span>
                    {t.message && <span className="ml-2 font-mono text-xs text-bad">{t.message}</span>}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <IOBlock label="Your output" text={t.stdout} tone={t.verdict === "ACCEPTED" ? "good" : "bad"} />
                    <IOBlock label="Expected" text={t.expected} />
                  </div>
                  {t.stderr && t.verdict !== "ACCEPTED" && (
                    <pre className="mt-2 max-h-32 overflow-auto rounded-lg bg-[#1d1214] p-2 font-mono text-xs whitespace-pre-wrap text-bad/90">
                      <ErrorText text={t.stderr} onJump={props.onJump} />
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )
        ) : sorted.length === 0 ? (
          <p className="text-sm text-faint">Submissions are judged on all hidden tests. Your first fully accepted submission decides your solve time.</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {sorted.map((s, i) => (
                <tr key={s.id} className="border-b border-line/60 last:border-0">
                  <td className="py-2 pr-3 font-mono text-xs text-faint">#{sorted.length - i}</td>
                  <td className={`py-2 pr-3 font-medium ${VERDICT_TONE[s.verdict]}`}>
                    {s.verdict === "QUEUED" || s.verdict === "RUNNING" ? "Judging…" : VERDICT_LABEL[s.verdict]}
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs text-muted">
                    {s.verdict === "QUEUED" || s.verdict === "RUNNING" ? "" : `${s.passed}/${s.total} tests`}
                  </td>
                  <td className="py-2 pr-3 text-xs text-muted">
                    {s.failedTest && s.verdict !== "ACCEPTED" && s.verdict !== "COMPILE_ERROR" && s.verdict !== "INTERNAL_ERROR" ? failedLabel(s.failedTest) : ""}
                    {s.message && (
                      <span className="ml-1 font-mono text-bad/90">
                        <ErrorText text={s.message} onJump={props.onJump} />
                      </span>
                    )}
                  </td>
                  <td className="py-2 text-right font-mono text-xs text-faint">
                    {s.runtimeMs !== undefined && s.verdict === "ACCEPTED" ? `${s.runtimeMs} ms max · ` : ""}
                    {new Date(s.submittedAt).toLocaleTimeString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function CustomRun(props: {
  busy: Busy;
  live: boolean;
  customInput: string;
  setCustomInput: (s: string) => void;
  customRun: SampleRunDTO | null;
  onRunCustom: () => void;
  onJump: (line: number) => void;
}) {
  const r = props.customRun;
  const t = r?.tests[0];
  return (
    <div className="grid h-full grid-cols-2 gap-3">
      <div className="flex min-h-0 flex-col">
        <textarea
          value={props.customInput}
          onChange={(e) => props.setCustomInput(e.target.value)}
          spellCheck={false}
          placeholder="stdin for your program"
          className="min-h-0 flex-1 resize-none rounded-lg border border-line bg-bg p-2 font-mono text-[13px] outline-none focus:border-accent"
        />
        <button
          onClick={props.onRunCustom}
          disabled={!props.live || !!props.busy}
          className="mt-2 self-start rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-40"
        >
          {props.busy === "custom" ? "Running…" : "Run with this input"}
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto">
        {props.busy === "custom" ? (
          <p className="text-sm text-muted">Running…</p>
        ) : !r ? (
          <p className="text-sm text-faint">Try your code on any input. Nothing is checked or recorded.</p>
        ) : r.compileError ? (
          <pre className="font-mono text-sm whitespace-pre-wrap text-bad"><ErrorText text={r.compileError} onJump={props.onJump} /></pre>
        ) : t ? (
          <>
            <p className="mb-1.5 text-sm">
              <span className={VERDICT_TONE[t.verdict]}>{t.verdict === "ACCEPTED" ? "Finished" : VERDICT_LABEL[t.verdict]}</span>
              <span className="ml-2 font-mono text-xs text-faint">{t.cpuMs} ms</span>
              {t.message && <span className="ml-2 font-mono text-xs text-bad">{t.message}</span>}
            </p>
            <IOBlock label="Output" text={t.stdout} />
            {t.stderr && (
              <pre className="mt-2 max-h-32 overflow-auto rounded-lg bg-[#1d1214] p-2 font-mono text-xs whitespace-pre-wrap text-bad/90">
                <ErrorText text={t.stderr} onJump={props.onJump} />
              </pre>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Error text where each reference to a line of the player's code jumps to it in the editor. */
function ErrorText({ text, onJump }: { text: string; onJump: (line: number) => void }) {
  return (
    <>
      {lineRefs(text).map((seg, i) =>
        typeof seg === "string" ? (
          seg
        ) : (
          <button
            key={i}
            type="button"
            onClick={() => onJump(seg.line)}
            title={`Go to line ${seg.line}`}
            className="underline decoration-dotted underline-offset-2 hover:text-ink"
          >
            {seg.text}
          </button>
        ),
      )}
    </>
  );
}
