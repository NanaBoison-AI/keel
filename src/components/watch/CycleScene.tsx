import { motion } from "motion/react";
import type { Scene } from "../../../schema/content";
import { revealCount } from "../../lib/watch";
import { Frame, Reveal, SceneTitle, type SceneProps } from "./kit";

/** The ring is an ellipse in a 100 × 120 box (the container's 5:6 shape): centre, radii. */
const CX = 50;
const CY = 60;
const RX = 36;
const RY = 47;

const angle = (n: number, i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;

/** Node centres as percentages of the container, starting at the top, clockwise. */
export function cyclePositions(n: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = angle(n, i);
    return { x: CX + RX * Math.cos(a), y: (CY + RY * Math.sin(a)) / 1.2 };
  });
}

/** The whole ring, drawn clockwise from the top. */
const RING = `M ${CX} ${CY - RY} A ${RX} ${RY} 0 0 1 ${CX} ${CY + RY} A ${RX} ${RY} 0 0 1 ${CX} ${CY - RY}`;

/** Arrowhead halfway between node i and node i+1, pointing clockwise along the ring. */
function head(n: number, i: number) {
  const a = angle(n, i + 0.5);
  const x = CX + RX * Math.cos(a);
  const y = CY + RY * Math.sin(a);
  const deg = (Math.atan2(RY * Math.cos(a), -RX * Math.sin(a)) * 180) / Math.PI;
  return `translate(${x} ${y}) rotate(${deg})`;
}

/**
 * Nodes on a ring; the ring draws itself round as each node appears, with an arrowhead between
 * each pair, and closes the loop at the end.
 */
export function CycleScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "cycle" }>>) {
  const n = scene.steps.length;
  const shown = revealCount(t, n, scene.duration, 0.6);
  const pos = cyclePositions(n);
  const closed = shown >= n && t >= 0.6 + scene.duration * 0.75;
  // How much of the ring is drawn: up to the newest node, and all of it once the loop closes.
  const drawn = closed ? 1 : Math.max(0, shown - 1) / n;
  return (
    <Frame className="gap-3">
      {scene.title && (
        <Reveal show reduced={reduced}>
          <SceneTitle text={scene.title} className="text-center" />
        </Reveal>
      )}
      <div className="relative mx-auto aspect-[5/6] w-[min(100%,22rem,46dvh)]">
        <svg aria-hidden viewBox="0 0 100 120" className="absolute inset-0 h-full w-full">
          <path
            d={RING}
            fill="none"
            strokeWidth={1.2}
            className="stroke-ink/10 dark:stroke-paper/15"
          />
          <motion.path
            d={RING}
            fill="none"
            strokeWidth={1.6}
            strokeLinecap="round"
            className="stroke-brass"
            initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 0 : 1 }}
            animate={
              reduced ? { pathLength: 1, opacity: drawn > 0 ? 1 : 0 } : { pathLength: drawn }
            }
            transition={{ duration: reduced ? 0.3 : 0.6, ease: "easeInOut" }}
          />
          {pos.map((_, i) => (
            <motion.g
              key={i}
              transform={head(n, i)}
              initial={{ opacity: 0 }}
              animate={{ opacity: (i === n - 1 ? closed : i + 1 < shown) ? 1 : 0 }}
              transition={{ duration: 0.3, delay: reduced ? 0 : 0.35 }}
            >
              <path d="M -2.6 -2.8 L 3 0 L -2.6 2.8 z" className="fill-brass" />
            </motion.g>
          ))}
        </svg>
        {scene.steps.map((step, i) => (
          <div
            key={i}
            className="absolute w-[30%] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${pos[i].x}%`, top: `${pos[i].y}%` }}
          >
            <Reveal
              show={i < shown}
              reduced={reduced}
              from="scale"
              duration={0.4}
              className="rounded-xl border border-sea/35 bg-white px-1.5 py-1.5 text-center shadow-sm dark:border-sea-light/30 dark:bg-ink-800"
            >
              <span className="block font-reading text-[11px] font-semibold leading-tight min-[400px]:text-xs">
                {step}
              </span>
            </Reveal>
          </div>
        ))}
      </div>
    </Frame>
  );
}
