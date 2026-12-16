/**
 * Matches block pasting from outside the editor. Text copied or cut from your own code is
 * still allowed, so moving code around works as usual.
 */
const squash = (s: string) => s.replace(/\s+/g, "");

/** True when every non-space character of `pasted`, in order, appears as one run inside one of `sources`. */
export function isOwnText(pasted: string, sources: readonly string[]): boolean {
  const p = squash(pasted);
  if (!p) return true;
  return sources.some((s) => squash(s).includes(p));
}

export const PASTE_BLOCKED_TEXT = "Pasting from outside the editor is off during matches. You can still copy and paste your own code.";
