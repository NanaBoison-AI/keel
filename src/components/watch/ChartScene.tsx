import { motion } from "motion/react";
import type { Scene } from "../../../schema/content";
import { Frame, muted, Reveal, SceneTitle, type SceneProps } from "./kit";

type S = Extract<Scene, { type: "chart" }>;

const W = 320;
const H = 230;
const PAD = { top: 22, right: 10, bottom: 18, left: 10 };
/** Approximate width of a 10px label character, and the tilt angle of long labels. */
const CH = 5.4;
const TILT = 38;

const fmt = (v: number) =>
  Math.abs(v) >= 1000
    ? v.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : String(+v.toFixed(2));

/** Plain SVG bar or line chart. Long labels tilt so they never collide. */
export function ChartScene({ scene, t, reduced }: SceneProps<S>) {
  const pts = scene.points;
  const n = pts.length;
  const longest = Math.max(...pts.map((p) => p.label.length)) * CH;
  const tilt = pts.some((p) => p.label.length * CH > (W - 20) / n - 4);
  const cos = Math.cos((TILT * Math.PI) / 180);
  const sin = Math.sin((TILT * Math.PI) / 180);
  // Tilted labels run up-left from their bar: leave room for the first one on the left.
  const left = tilt ? Math.max(PAD.left, longest * cos - (W - 20) / n / 2 + 4) : PAD.left;
  const slot = (W - left - PAD.right) / n;
  const bottom = PAD.bottom + (tilt ? longest * sin + 4 : 0);
  const max = Math.max(0, ...pts.map((p) => p.value));
  const min = Math.min(0, ...pts.map((p) => p.value));
  const span = max - min || 1;
  const plotH = H - PAD.top - bottom;
  const y = (v: number) => PAD.top + ((max - v) / span) * plotH;
  const cx = (i: number) => left + slot * i + slot / 2;
  const grow = t >= 0.5;
  const ease = { duration: reduced ? 0.3 : 0.9, ease: [0.22, 1, 0.36, 1] as const };
  const line = pts.map((p, i) => `${i ? "L" : "M"} ${cx(i)} ${y(p.value)}`).join(" ");

  return (
    <Frame className="gap-3">
      <Reveal show reduced={reduced}>
        <SceneTitle text={scene.title} />
        {scene.unit && (
          <p className={`mt-1 font-sans text-xs font-semibold ${muted}`}>{scene.unit}</p>
        )}
      </Reveal>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible"
        role="img"
        aria-label={scene.title}
      >
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(0)}
          y2={y(0)}
          className="stroke-ink/30 dark:stroke-paper/30"
          strokeWidth={1}
        />
        {scene.kind === "bar" ? (
          pts.map((p, i) => {
            const top = Math.min(y(p.value), y(0));
            const h = Math.abs(y(p.value) - y(0));
            const bw = Math.min(44, slot * 0.62);
            return (
              <g key={i}>
                {reduced ? (
                  <motion.rect
                    x={cx(i) - bw / 2}
                    y={top}
                    width={bw}
                    height={h}
                    rx={4}
                    className="fill-sea dark:fill-sea-light"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: grow ? 1 : 0 }}
                    transition={{ duration: 0.3 }}
                  />
                ) : (
                  // attrY animates the SVG attribute (a plain `y` would become a CSS transform).
                  <motion.rect
                    x={cx(i) - bw / 2}
                    width={bw}
                    rx={4}
                    className="fill-sea dark:fill-sea-light"
                    initial={{ attrY: y(0), height: 0 }}
                    animate={grow ? { attrY: top, height: h } : { attrY: y(0), height: 0 }}
                    transition={{ ...ease, delay: i * 0.12 }}
                  />
                )}
                <motion.text
                  x={cx(i)}
                  y={p.value >= 0 ? top - 5 : top + h + 12}
                  textAnchor="middle"
                  className="fill-current font-sans text-[11px] font-bold"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: grow ? 1 : 0 }}
                  transition={{ duration: 0.3, delay: reduced ? 0 : 0.5 + i * 0.12 }}
                >
                  {fmt(p.value)}
                </motion.text>
              </g>
            );
          })
        ) : (
          <>
            <motion.path
              d={line}
              fill="none"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-sea dark:stroke-sea-light"
              initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 0 : 1 }}
              animate={grow ? { pathLength: 1, opacity: 1 } : {}}
              transition={{ duration: reduced ? 0.3 : 1.4, ease: "easeInOut" }}
            />
            {pts.map((p, i) => (
              <motion.g
                key={i}
                initial={{ opacity: 0 }}
                animate={{ opacity: grow ? 1 : 0 }}
                transition={{ duration: 0.3, delay: reduced ? 0 : 0.2 + (1.2 * i) / n }}
              >
                <circle cx={cx(i)} cy={y(p.value)} r={3.5} className="fill-brass" />
                <text
                  x={cx(i)}
                  y={y(p.value) - 8}
                  textAnchor="middle"
                  className="fill-current font-sans text-[11px] font-bold"
                >
                  {fmt(p.value)}
                </text>
              </motion.g>
            ))}
          </>
        )}
        {pts.map((p, i) =>
          tilt ? (
            <text
              key={i}
              transform={`translate(${cx(i)} ${y(min) + 12}) rotate(-${TILT})`}
              textAnchor="end"
              className="fill-current font-sans text-[10px] opacity-75"
            >
              {p.label}
            </text>
          ) : (
            <text
              key={i}
              x={cx(i)}
              y={y(min) + 14}
              textAnchor="middle"
              className="fill-current font-sans text-[10px] opacity-75"
            >
              {p.label}
            </text>
          ),
        )}
      </svg>
      <p className={`font-sans text-[11px] leading-snug ${muted}`}>{scene.sourceNote}</p>
    </Frame>
  );
}
