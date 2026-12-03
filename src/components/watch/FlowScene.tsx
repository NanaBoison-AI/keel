import { motion } from "motion/react";
import type { Scene } from "../../../schema/content";
import { revealCount } from "../../lib/watch";
import { Frame, Reveal, SceneTitle, type SceneProps } from "./kit";

/** An arrow that draws itself (down on narrow screens, right on wide ones). */
function Arrow({ show, reduced }: { show: boolean; reduced: boolean }) {
  const draw = {
    initial: { pathLength: reduced ? 1 : 0, opacity: reduced ? 0 : 1 },
    animate: show
      ? { pathLength: 1, opacity: 1 }
      : { pathLength: reduced ? 1 : 0, opacity: reduced ? 0 : 1 },
    transition: { duration: reduced ? 0.3 : 0.45 },
  };
  return (
    <>
      <svg
        aria-hidden
        viewBox="0 0 24 18"
        className="mx-auto h-4 w-6 shrink-0 text-brass sm:hidden"
      >
        <motion.path
          d="M12 1v14M6 10l6 6 6-6"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...draw}
        />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 18 24"
        className="my-auto hidden h-6 w-4 shrink-0 text-brass sm:block"
      >
        <motion.path
          d="M1 12h14M10 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...draw}
        />
      </svg>
    </>
  );
}

export function FlowScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "flow" }>>) {
  const shown = revealCount(t, scene.steps.length, scene.duration, 0.6);
  const dense = scene.steps.length > 4;
  return (
    <Frame>
      {scene.title && (
        <Reveal show reduced={reduced}>
          <SceneTitle text={scene.title} />
        </Reveal>
      )}
      <ol className={`flex flex-col sm:flex-row sm:items-stretch ${dense ? "gap-1" : "gap-1.5"}`}>
        {scene.steps.map((step, i) => (
          <li key={i} className="contents">
            {i > 0 && <Arrow show={i < shown} reduced={reduced} />}
            <Reveal
              show={i < shown}
              reduced={reduced}
              from="scale"
              duration={0.4}
              className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-sea/35 bg-white px-3 shadow-sm dark:border-sea-light/30 dark:bg-ink-800 ${dense ? "py-1.5" : "py-2.5"}`}
            >
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sea font-sans text-xs font-bold text-white dark:bg-sea-light dark:text-ink"
              >
                {i + 1}
              </span>
              <span
                className={`font-reading font-semibold leading-snug ${dense ? "text-sm" : "text-base"}`}
              >
                {step}
              </span>
            </Reveal>
          </li>
        ))}
      </ol>
    </Frame>
  );
}
