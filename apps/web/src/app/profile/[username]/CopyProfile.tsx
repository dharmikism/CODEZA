"use client";

import { useEffect, useRef, useState } from "react";

export function CopyProfile() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy profile link", url);
    }
  }
  return (
    <button type="button" onClick={copy} title="Copy profile link" aria-label={copied ? "Link copied" : "Copy profile link"}
      className="flex size-8 shrink-0 items-center justify-center rounded border border-white/20 text-zinc-300 hover:border-ink hover:text-ink">
      <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {copied ? <path d="m4 13 5 5L20 6" /> : <path d="M10 14l4-4m-6 1-3 3a4 4 0 0 0 6 6l3-3m2-4 3-3a4 4 0 0 0-6-6l-3 3" />}
      </svg>
      <span className="sr-only" role="status">{copied ? "Profile link copied" : ""}</span>
    </button>
  );
}
