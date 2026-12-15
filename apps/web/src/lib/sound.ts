/**
 * A short chime when a match is found, for players who switch tabs while queueing.
 *
 * Browsers only let a page play audio after a user gesture, so `unlockSound()` must be
 * called from a click (Find match, Rematch). The context lives at module level and
 * survives client-side navigation from /play to the match room.
 */
const KEY = "codeza:sound";
let ctx: AudioContext | null = null;

export function soundEnabled(): boolean {
  return typeof window !== "undefined" && localStorage.getItem(KEY) !== "off";
}

export function setSoundEnabled(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
}

export function unlockSound() {
  if (typeof window === "undefined" || !soundEnabled()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    ctx = null; // no Web Audio: stay silent
  }
}

/** Two rising notes. Silent if sound is off or was never unlocked by a click. */
export function playMatchFound() {
  if (!ctx || !soundEnabled()) return;
  const t0 = ctx.currentTime + 0.02;
  [
    [660, 0],
    [990, 0.14],
  ].forEach(([freq, delay]) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = t0 + delay;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
}
