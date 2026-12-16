"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import type { OnMount, OnChange } from "@monaco-editor/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { VERDICT_LABEL, type ProblemDTO, type SampleRunDTO, type SubmissionDTO, type Verdict } from "@codeza/shared";
import { lineRefs } from "@/lib/pyErrors";

const Editor = dynamic(async () => {
  const { loader, default: MonacoEditor } = await import("@monaco-editor/react");
  loader.config({ paths: { vs: "/monaco/vs" } });
  return MonacoEditor;
}, { ssr: false });

export function PythonEditor({ initialCode, path, onMount, onChange, readOnly }: {
  initialCode: string;
  path: string;
  onMount: OnMount;
  onChange: OnChange;
  readOnly: boolean;
}) {
  return (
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
      path={path}
      onChange={onChange}
      onMount={onMount}
      options={{
        fontSize: 14,
        wordWrap: "on",
        fontFamily: "var(--font-mono-face), monospace",
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        readOnly,
        automaticLayout: true,
        padding: { top: 12 },
        dropIntoEditor: { enabled: false },
      }}
    />
  );
}

export function ProblemPanel({ problem: p, hint }: { problem: ProblemDTO; hint?: string }) {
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
      {hint && (
        <details className="mt-5 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-accent hover:text-accent-hover">Practice hint</summary>
          <p className="pt-2 leading-relaxed text-zinc-300">{hint}</p>
        </details>
      )}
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

export type Panel = "run" | "custom" | "subs";
export type Busy = "run" | "custom" | "submit" | null;

export function OutputPanel(props: {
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
      className={`border-b-2 px-1.5 py-2 text-xs sm:px-3 sm:text-sm ${panel === id ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex h-[min(30dvh,15rem)] shrink-0 flex-col border-t border-line bg-surface">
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
          aria-label="Custom input"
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
