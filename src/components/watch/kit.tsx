import { motion } from "motion/react";
import type { Scene } from "../../../schema/content";

/** What every scene template receives. `t` = seconds into the scene (Infinity when it ended). */
export interface SceneProps<S extends Scene = Scene> {
  scene: S;
  t: number;
  reduced: boolean;
}

/** Picks the first class whose max length fits `len` (the last one is the fallback). */
export function fit(len: number, ladder: [number, string][]): string {
  for (const [max, cls] of ladder) if (len <= max) return cls;
  return ladder[ladder.length - 1][1];
}

type From = "up" | "down" | "left" | "right" | "scale" | "none";
const OFFSET: Record<From, Record<string, number>> = {
  up: { y: 18 },
  down: { y: -18 },
  left: { x: -36 },
  right: { x: 36 },
  scale: { scale: 0.82 },
  none: {},
};
const SETTLED: Record<From, Record<string, number>> = {
  up: { y: 0 },
  down: { y: 0 },
  left: { x: 0 },
  right: { x: 0 },
  scale: { scale: 1 },
  none: {},
};

/**
 * Fades (and, without reduced motion, moves) its children in once `show` is true. Hidden items
 * keep their space, so the layout never jumps and is sized for the full content from the start.
 */
export function Reveal({
  show,
  reduced,
  from = "up",
  className,
  children,
  duration = 0.5,
}: {
  show: boolean;
  reduced: boolean;
  from?: From;
  className?: string;
  children: React.ReactNode;
  duration?: number;
}) {
  const move = reduced ? "none" : from;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, ...OFFSET[move] }}
      animate={show ? { opacity: 1, ...SETTLED[move] } : { opacity: 0, ...OFFSET[move] }}
      transition={{ duration: reduced ? 0.3 : duration, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** Vertical centring and the standard measure for a scene. */
export function Frame({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto flex h-full w-full max-w-xl flex-col justify-center gap-5 px-6 py-4 ${className}`}
    >
      {children}
    </div>
  );
}

export function SceneTitle({ text, className = "" }: { text: string; className?: string }) {
  return (
    <h2
      className={`font-display font-semibold leading-tight ${fit(text.length, [
        [40, "text-[28px] min-[400px]:text-3xl"],
        [60, "text-2xl min-[400px]:text-[28px]"],
        [80, "text-xl min-[400px]:text-2xl"],
      ])} ${className}`}
    >
      {text}
    </h2>
  );
}

/** Small muted label (kickers, units, sources). */
export const muted = "text-ink/70 dark:text-paper/70";
