import type { Scene } from "../../../schema/content";
import { revealCount } from "../../lib/watch";
import { Frame, Reveal, type SceneProps } from "./kit";

export function RecapScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "recap" }>>) {
  const shown = revealCount(t, 3, scene.duration, 0.7);
  return (
    <Frame>
      <Reveal show reduced={reduced}>
        <h2 className="font-display text-[28px] font-semibold leading-tight">
          Three things to keep
        </h2>
      </Reveal>
      <ol className="space-y-4">
        {scene.items.map((item, i) => (
          <li key={i}>
            <Reveal
              show={i < shown}
              reduced={reduced}
              from="left"
              className="flex items-start gap-3"
            >
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brass font-display text-base font-bold text-ink"
              >
                {i + 1}
              </span>
              <span className="pt-0.5 font-reading text-lg leading-snug">{item}</span>
            </Reveal>
          </li>
        ))}
      </ol>
    </Frame>
  );
}
