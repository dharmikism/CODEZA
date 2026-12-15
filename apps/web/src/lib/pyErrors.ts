/**
 * Where a Python error points in the player's own code.
 *
 * The sandbox writes the code to /work/solution.py. Compile errors come back as
 * "SyntaxError: msg (line N)"; runtime errors as a normal traceback on stderr.
 */
export type CodeError = { line: number; message: string };

const COMPILE_LINE = /\s*\(line (\d+)\)\s*$/;
const FRAME = /File "[^"\n]*solution\.py", line (\d+)/g;

export function errorLocation(text: string | null | undefined, lineCount = Infinity): CodeError | null {
  if (!text) return null;
  const clamp = (n: number) => Math.max(1, Math.min(n, lineCount));
  const lines = text.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
  const last = lines.at(-1) ?? "";

  const compile = last.match(COMPILE_LINE);
  if (compile && !text.includes("Traceback")) {
    return { line: clamp(Number(compile[1])), message: last.replace(COMPILE_LINE, "") };
  }

  // The innermost frame in the player's file is the line that failed (library frames come after it).
  const frames = [...text.matchAll(FRAME)];
  if (!frames.length) return null;
  return { line: clamp(Number(frames.at(-1)![1])), message: last.trim() };
}

export type Segment = string | { line: number; text: string };

/** Splits error text so each "line N" that refers to the player's code can become a link. */
export function lineRefs(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /(File "[^"\n]*solution\.py", )(line (\d+))|\((line (\d+))\)\s*$/gm;
  let at = 0;
  for (const m of text.matchAll(re)) {
    const label = m[2] ?? m[4];
    const n = Number(m[3] ?? m[5]);
    const start = m.index! + m[0].indexOf(label);
    out.push(text.slice(at, start), { line: n, text: label });
    at = start + label.length;
  }
  out.push(text.slice(at));
  return out.filter((s) => s !== "");
}
