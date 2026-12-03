import { motion } from "motion/react";
import type { Scene } from "../../../schema/content";
import { revealCount } from "../../lib/watch";
import { Frame, Reveal, SceneTitle, type SceneProps } from "./kit";

/**
 * A line draws along the events, which pop in one by one. On phones the line runs down the screen
 * (six events side by side don't fit a narrow screen); from 640px wide it runs across.
 */
export function TimelineScene({
  scene,
  t,
  reduced,
}: SceneProps<Extract<Scene, { type: "timeline" }>>) {
  const shown = revealCount(t, scene.events.length, scene.duration, 0.7);
  const dense = scene.events.length > 4;
  const draw = (axis: "scaleX" | "scaleY") =>
    reduced
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.3 } }
      : {
          initial: { [axis]: 0 },
          animate: { [axis]: 1 },
          transition: { duration: Math.min(2.5, scene.duration * 0.6), ease: "easeInOut" as const },
        };
  return (
    <Frame>
      {scene.title && (
        <Reveal show reduced={reduced}>
          <SceneTitle text={scene.title} />
        </Reveal>
      )}
      <div className="relative">
        <motion.div
          aria-hidden
          className="absolute bottom-2 left-[7px] top-2 w-0.5 origin-top rounded-full bg-sea/50 sm:hidden dark:bg-sea-light/50"
          {...draw("scaleY")}
        />
        <motion.div
          aria-hidden
          className="absolute left-2 right-2 top-[7px] hidden h-0.5 origin-left rounded-full bg-sea/50 sm:block dark:bg-sea-light/50"
          {...draw("scaleX")}
        />
        <ol className={`relative flex flex-col sm:flex-row sm:gap-3 ${dense ? "gap-2" : "gap-3"}`}>
          {scene.events.map((e, i) => (
            <li key={i} className="min-w-0 flex-1">
              <Reveal
                show={i < shown}
                reduced={reduced}
                from="scale"
                duration={0.4}
                className="flex gap-3 sm:flex-col sm:gap-2"
              >
                <span
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-[3px] border-brass bg-paper dark:bg-ink sm:mt-0"
                />
                <span className="min-w-0">
                  <span
                    className={`block font-sans font-extrabold ${dense ? "text-xs" : "text-sm"} text-sea-dark dark:text-sea-light`}
                  >
                    {e.when}
                  </span>
                  <span
                    className={`block font-reading leading-snug ${dense ? "text-sm" : "text-[15px]"}`}
                  >
                    {e.what}
                  </span>
                </span>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </Frame>
  );
}
