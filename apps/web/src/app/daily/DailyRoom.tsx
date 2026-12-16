"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { OnMount } from "@monaco-editor/react";
import { VERDICT_LABEL, type Ack, type ProblemDTO, type SampleRunDTO, type SubmissionDTO } from "@codeza/shared";
import { getSocket, useSocketConnected, type CodezaSocket } from "@/lib/socket";
import { ProblemPanel, OutputPanel, PythonEditor, type Busy, type Panel } from "@/components/PracticePanels";

interface DailyProps {
  problem: ProblemDTO;
  hint?: string;
  day: string;
  userId: string | null;
  reset: number;
  serverNow: number;
  streak: number;
  count: number;
  alreadySolved: boolean;
}

function Countdown({ deadline, initialMs, setExpired }: {
  deadline: number;
  initialMs: number;
  setExpired: (value: boolean) => void;
}) {
  const [seconds, setSeconds] = useState(Math.ceil(initialMs / 1000));
  useEffect(() => {
    const tick = () => {
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      if (remaining <= 0) setExpired(true);
      else setSeconds(remaining);
    };
    tick();
    const interval = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline, setExpired]);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((v) => String(v).padStart(2, "0")).join(":");
  return <span>Resets in <span className="font-mono tabular-nums text-ink">{time}</span></span>;
}

// Socket.IO rejects timed acknowledgements on disconnect, so a lost reply
// doesn't leave the editor locked until the full judging timeout.
async function judgeReply<T>(response: Promise<Parameters<Ack<T>>[0]>) {
  const reply = await response.catch(() => {
    throw new Error("No result received. You can safely try again.");
  });
  if (!reply.ok) throw new Error(reply.error);
  return reply.data;
}

export function DailyRoom(props: DailyProps) {
  const { day, problem, userId } = props;
  const router = useRouter();
  const initialMs = props.reset - props.serverNow;
  const [deadline] = useState(() => Date.now() + initialMs);
  const [expired, setExpired] = useState(initialMs <= 0);
  const [checkSolve, setCheckSolve] = useState(false);
  const [socket, setSocket] = useState<CodezaSocket | null>(null);
  const connected = useSocketConnected(socket);
  const [view, setView] = useState<"problem" | "code">("problem");
  const [panel, setPanel] = useState<Panel>("run");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ kind: NonNullable<Busy>; message: string } | null>(null);
  const [run, setRun] = useState<SampleRunDTO | null>(null);
  const [customRun, setCustomRun] = useState<SampleRunDTO | null>(null);
  const [input, setInput] = useState(problem.samples[0]?.input ?? "");
  const [subs, setSubs] = useState<SubmissionDTO[]>([]);
  const [initial, setInitial] = useState<string | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [notice, setNotice] = useState("");
  const editor = useRef<Parameters<OnMount>[0] | null>(null);
  const draftKey = `codeza:daily:${userId}:${day}`;
  const newlySolved = !props.alreadySolved && subs.some((s) => s.verdict === "ACCEPTED");
  const solved = props.alreadySolved || newlySolved;
  const streak = props.streak + Number(newlySolved);
  const solvers = props.count + Number(newlySolved);
  const available = connected && editorReady && !expired;

  useEffect(() => {
    if (!userId) return;
    setSocket(getSocket());
    try {
      setInitial(localStorage.getItem(draftKey) ?? problem.starterCode);
    } catch {
      setInitial(problem.starterCode);
    }
  }, [userId, draftKey, problem.starterCode]);

  // A submission can still earn credit while its socket is disconnected.
  useEffect(() => {
    if (checkSolve && connected && Date.now() < deadline) {
      setCheckSolve(false);
      router.refresh();
    }
  }, [checkSolve, connected, deadline, router]);

  async function evaluate(kind: NonNullable<Busy>) {
    if (!socket?.connected || !available || busy || (kind === "submit" && solved)) return;
    if (Date.now() >= deadline) return setExpired(true);
    const request = { day, code: editor.current?.getValue() ?? "" };
    setBusy(kind);
    setPanel(kind === "submit" ? "subs" : kind);
    setError(null);
    setNotice("");
    try {
      if (kind === "submit") {
        const result = await judgeReply<SubmissionDTO>(socket.timeout(120_000).emitWithAck("daily:submit", request));
        setSubs((prev) => [...prev, result]);
        setNotice(`${VERDICT_LABEL[result.verdict]}. ${result.passed} of ${result.total} tests passed.`);
        // Preserve the verdict and draft if judging finished after midnight.
        if (result.verdict === "ACCEPTED" && Date.now() < deadline) router.refresh();
      } else {
        const payload = kind === "custom" ? { ...request, input } : request;
        const result = await judgeReply<SampleRunDTO>(socket.timeout(60_000).emitWithAck("daily:run", payload));
        if (kind === "custom") setCustomRun(result);
        else setRun(result);
        setNotice(result.compileError ?? result.tests.map((t) => VERDICT_LABEL[t.verdict]).join(", "));
      }
    } catch (e) {
      if (kind === "submit" && !socket.connected) setCheckSolve(true);
      setError({ kind, message: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const action = useRef(evaluate);
  action.current = evaluate;
  const mount: OnMount = (ed, monaco) => {
    editor.current = ed;
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => void action.current("run"));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => void action.current("submit"));
    setEditorReady(true);
  };

  return (
    <main className="mx-auto flex h-[calc(100dvh-3.5rem)] min-h-[32rem] max-w-[110rem] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-line bg-gradient-to-r from-accent/10 via-surface to-surface px-4 py-3 sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-bold text-accent">Daily problem</span>
            <time className="text-xs text-muted" dateTime={day}>
              {new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
            </time>
          </div>
          <p className="text-xs text-muted">Solo practice · Unrated · New at midnight UK time</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted sm:text-sm">
          {solved && <span className="font-semibold text-good">{expired ? "Solved ✓" : "Solved today ✓"}</span>}
          {userId && <span className="font-medium text-ink">{streak ? streak + "-day streak" : "Start a streak"}</span>}
          <span>{solvers} {solvers === 1 ? "solver" : "solvers"}</span>
          {expired ? (
            <span role="status">Day ended · <a className="font-semibold text-accent underline" href="/daily">Open new problem →</a></span>
          ) : (
            <Countdown deadline={deadline} initialMs={initialMs} setExpired={setExpired} />
          )}
        </div>
      </div>
      {userId && (
        <div className="flex border-b border-line md:hidden">
          {(["problem", "code"] as const).map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}
              className={`flex-1 border-b-2 py-2 text-sm capitalize ${view === v ? "border-accent" : "border-transparent text-muted"}`}>
              {v}
            </button>
          ))}
        </div>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(320px,40%)_minmax(0,1fr)]">
        <div className={`min-h-0 ${view === "problem" ? "grid" : "hidden"} md:grid`}>
          <ProblemPanel problem={problem} hint={props.hint} />
        </div>
        {!userId ? (
          <section className="grid place-content-center gap-3 border-line bg-surface p-5 text-center max-md:row-start-1 md:border-l">
            <h2 className="font-display text-xl font-semibold">Ready to try it?</h2>
            <p className="max-w-xs text-sm text-muted">Run Python, check hidden tests and build a daily streak.</p>
            <div className="flex items-center justify-center gap-5 text-sm">
              <Link href="/signup?next=/daily" className="rounded-lg bg-accent px-4 py-2 font-medium text-accent-ink hover:bg-accent-hover">Sign up free</Link>
              <Link href="/login?next=/daily" className="hover:underline">Log in</Link>
            </div>
          </section>
        ) : (
          <section className={`min-h-0 min-w-0 flex-col border-line md:flex md:border-l ${view === "code" ? "flex" : "hidden"}`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
              <span className="rounded bg-surface-2 px-2 py-1 font-mono text-xs text-muted">Python 3.12</span>
              <span className="hidden text-xs text-muted xl:inline">Ctrl+Enter run · Ctrl+Shift+Enter submit</span>
              <button onClick={() => void evaluate("run")} disabled={!available || !!busy}
                className="ml-auto rounded-md border border-line px-2 py-1.5 text-sm hover:bg-surface-2 disabled:opacity-50 sm:px-3">
                {busy === "run" ? "Running…" : "Run samples"}
              </button>
              <button onClick={() => void evaluate("submit")} disabled={!available || !!busy || solved}
                className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-60">
                {busy === "submit" ? "Judging…" : solved ? "Solved" : "Submit"}
              </button>
            </div>
            {!connected && !expired && <p className="px-4 py-2 text-sm text-muted" role="status">Connecting to the judge…</p>}
            {error && !(error.kind === "submit" && solved) && (
              <p role="alert" className="px-4 py-2 text-sm text-bad">{error.message} <a className="underline" href="/daily">Reload</a></p>
            )}
            <div className="min-h-0 flex-1">
              {initial !== null && (
                <PythonEditor path={`daily-${day}.py`} initialCode={initial} onMount={mount} readOnly={false}
                  onChange={(code) => {
                    try { localStorage.setItem(draftKey, code ?? ""); } catch { /* Storage is optional. */ }
                  }}
                />
              )}
            </div>
            <OutputPanel panel={panel} setPanel={setPanel} run={run} subs={subs} busy={busy}
              live={available} customInput={input} setCustomInput={setInput} customRun={customRun}
              onRunCustom={() => void evaluate("custom")} sampleCount={problem.samples.length}
              onJump={(line) => {
                editor.current?.revealLineInCenter(line);
                editor.current?.setPosition({ lineNumber: line, column: 1 });
                editor.current?.focus();
              }}
            />
            <div role="status" className="sr-only">{notice}</div>
          </section>
        )}
      </div>
    </main>
  );
}
