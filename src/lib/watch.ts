import type { Pack, Scene, Watch } from "../../schema/content";
import { watchSeconds } from "../../schema/content";
import type { WatchProgressRow } from "./db";

export { watchSeconds };

/** Whole minutes for the "Watch · 5 min" label (at least 1). */
export const watchMinutes = (w: Watch) => Math.max(1, Math.round(watchSeconds(w) / 60));

/** The pack's Watch, if it may be played (books, briefings, Life lessons only). */
export function playableWatch(pack: Pack | undefined): Watch | undefined {
  if (!pack?.watch) return undefined;
  const ok =
    pack.type === "book" ||
    pack.type === "briefing" ||
    (pack.type === "series" && pack.origin === "ai");
  return ok ? pack.watch : undefined;
}

/**
 * Where to start: the saved scene, unless the Watch changed since (new version), it was watched to
 * the end, or the saved index no longer exists. Then from the start.
 */
export function resumeIndex(row: WatchProgressRow | undefined, watch: Watch): number {
  if (!row || row.watchVersion !== watch.version || row.watchedAt) return 0;
  return Math.min(Math.max(0, row.sceneIndex), watch.scenes.length - 1);
}

/** Player state. `held` is the press-and-hold pause; `paused` the explicit one (shows the overlay). */
export interface PlayerState {
  index: number;
  /** Milliseconds into the current scene. */
  elapsed: number;
  paused: boolean;
  held: boolean;
  ended: boolean;
}

export type PlayerAction =
  | { type: "tick"; ms: number }
  | { type: "next" }
  | { type: "prev" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "toggle" }
  | { type: "hold" }
  | { type: "release" }
  | { type: "restart" }
  | { type: "goto"; index: number };

export const initialPlayer = (index = 0): PlayerState => ({
  index,
  elapsed: 0,
  paused: false,
  held: false,
  ended: false,
});

export const isPlaying = (s: PlayerState) => !s.paused && !s.held && !s.ended;

/** Pure reducer for the player; `durations` are the scenes' durations in seconds. */
export function playerReducer(durations: number[]) {
  const last = durations.length - 1;
  return (s: PlayerState, a: PlayerAction): PlayerState => {
    switch (a.type) {
      case "tick": {
        if (!isPlaying(s)) return s;
        const elapsed = s.elapsed + a.ms;
        if (elapsed < durations[s.index] * 1000) return { ...s, elapsed };
        // Scene over: next one, or the end (the recap stays up).
        if (s.index >= last) return { ...s, elapsed: durations[last] * 1000, ended: true };
        return { ...s, index: s.index + 1, elapsed: 0 };
      }
      case "next":
        if (s.ended) return s;
        if (s.index >= last)
          return { ...s, elapsed: durations[last] * 1000, ended: true, paused: false };
        return { ...s, index: s.index + 1, elapsed: 0 };
      case "prev":
        // Like stories: back to the start of this scene if well into it, else the previous one.
        if (s.ended) return { ...s, ended: false, elapsed: 0 };
        if (s.elapsed > 1500 || s.index === 0) return { ...s, elapsed: 0 };
        return { ...s, index: s.index - 1, elapsed: 0 };
      case "pause":
        return s.ended ? s : { ...s, paused: true };
      case "resume":
        return { ...s, paused: false, held: false };
      case "toggle":
        if (s.ended) return { ...initialPlayer(0) };
        return { ...s, paused: !s.paused };
      case "hold":
        return s.ended ? s : { ...s, held: true };
      case "release":
        return { ...s, held: false };
      case "restart":
        return initialPlayer(0);
      case "goto":
        return { ...initialPlayer(Math.min(Math.max(0, a.index), last)) };
    }
  };
}

/** Seconds from the start of the Watch to the start of each scene. */
export function sceneStarts(watch: Watch): number[] {
  let t = 0;
  return watch.scenes.map((s) => {
    const at = t;
    t += s.duration;
    return at;
  });
}

/**
 * How many of `n` items are on screen `t` seconds into a scene of `duration` seconds. Items appear
 * evenly over the first ~75% of the scene, so the last one still has time to be read.
 */
export function revealCount(t: number, n: number, duration: number, start = 0.4): number {
  if (n <= 0) return 0;
  const step = Math.max(0.35, (duration * 0.75 - start) / n);
  return Math.min(n, Math.max(0, Math.floor((t - start) / step) + 1));
}

/** Plain text of a scene, announced to screen readers. */
export function sceneText(s: Scene): string {
  switch (s.type) {
    case "title":
      return [s.kicker, s.title, s.subtitle].filter(Boolean).join(". ");
    case "statement":
      return s.text;
    case "list":
      return `${s.title}: ${s.items.join("; ")}`;
    case "compare":
      return [
        s.title,
        `${s.left.label}: ${s.left.points.join("; ")}`,
        `${s.right.label}: ${s.right.points.join("; ")}`,
      ]
        .filter(Boolean)
        .join(". ");
    case "number":
      return [`${s.value}: ${s.label}`, s.context].filter(Boolean).join(". ");
    case "flow":
      return [s.title, s.steps.join(", then ")].filter(Boolean).join(": ");
    case "cycle":
      return [s.title, `${s.steps.join(", then ")}, and round again`].filter(Boolean).join(": ");
    case "timeline":
      return [s.title, s.events.map((e) => `${e.when}: ${e.what}`).join("; ")]
        .filter(Boolean)
        .join(". ");
    case "chart":
      return `${s.title}. ${s.points.map((p) => `${p.label}: ${p.value}${s.unit ? ` ${s.unit}` : ""}`).join("; ")}. ${s.sourceNote}`;
    case "quote":
      return `“${s.text}” ${s.attribution}`;
    case "action":
      return `${s.title}: ${s.text}`;
    case "recap":
      return `Recap: ${s.items.map((x, i) => `${i + 1}. ${x}`).join(" ")}`;
  }
}

/**
 * A leading number that can count up: "23 per cent" → {prefix "", n 23, suffix " per cent"}.
 * Returns null when the value doesn't start with a number ("Book 2", "x2" are scaled in instead).
 */
export function parseCountable(
  value: string,
): { prefix: string; n: number; decimals: number; commas: boolean; suffix: string } | null {
  const m = /^([$£€₵~≈+−-]?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(.*)$/.exec(value);
  if (!m) return null;
  const int = m[2].replace(/,/g, "");
  const dec = m[3] ?? "";
  return {
    prefix: m[1],
    n: Number(int + dec),
    decimals: dec ? dec.length - 1 : 0,
    commas: m[2].includes(","),
    suffix: m[4],
  };
}

export function formatCount(
  c: NonNullable<ReturnType<typeof parseCountable>>,
  fraction: number,
): string {
  const v = c.n * Math.min(1, Math.max(0, fraction));
  const num = c.commas
    ? v.toLocaleString("en-US", {
        minimumFractionDigits: c.decimals,
        maximumFractionDigits: c.decimals,
      })
    : v.toFixed(c.decimals);
  return `${c.prefix}${num}${c.suffix}`;
}

/** Text of the Watch recap saved to the Notebook. */
export function recapSnapshotBody(items: string[]): string {
  return items.map((x, i) => `${i + 1}. ${x}`).join("\n");
}
