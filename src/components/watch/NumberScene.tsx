import type { Scene } from "../../../schema/content";
import { formatCount, parseCountable } from "../../lib/watch";
import { fit, Frame, muted, Reveal, type SceneProps } from "./kit";

const COUNT_SECONDS = 1.4;

export function NumberScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "number" }>>) {
  const c = parseCountable(scene.value);
  // Ease-out count up over the first 1.4 s.
  const f = Math.min(1, Math.max(0, t / COUNT_SECONDS));
  const shown = c ? formatCount(c, 1 - Math.pow(1 - f, 3)) : scene.value;
  const size = fit(scene.value.length, [
    [4, "text-[88px]"],
    [8, "text-6xl min-[400px]:text-7xl"],
    [12, "text-5xl min-[400px]:text-6xl"],
    [16, "text-[34px] min-[400px]:text-[38px]"],
  ]);
  return (
    <Frame className="text-center">
      <Reveal show reduced={reduced} from={c ? "up" : "scale"} duration={0.6}>
        <p
          className={`font-display font-bold leading-none tabular-nums [overflow-wrap:anywhere] text-sea-dark dark:text-brass-light ${size}`}
          // Screen readers get the final value from the live region, not the counting digits.
          aria-hidden
        >
          {/* An invisible copy of the final value reserves the width, so counting never shifts it. */}
          <span className="grid">
            <span className="invisible col-start-1 row-start-1">{scene.value}</span>
            <span className="col-start-1 row-start-1">{shown}</span>
          </span>
        </p>
      </Reveal>
      <Reveal show={t >= 0.6} reduced={reduced}>
        <p className="font-reading text-xl font-semibold leading-snug">{scene.label}</p>
      </Reveal>
      {scene.context && (
        <Reveal show={t >= 1.6} reduced={reduced}>
          <p className={`font-reading text-base leading-snug ${muted}`}>{scene.context}</p>
        </Reveal>
      )}
    </Frame>
  );
}
