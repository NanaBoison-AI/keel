import type { Scene } from "../../../schema/content";
import { Frame, Reveal, type SceneProps } from "./kit";

export function ActionScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "action" }>>) {
  return (
    <Frame>
      <Reveal
        show
        reduced={reduced}
        from="up"
        duration={0.6}
        className="rounded-3xl border-l-[6px] border-brass bg-brass/15 p-5 dark:bg-brass/10"
      >
        <p className="font-sans text-xs font-extrabold uppercase tracking-[0.18em] text-brass-dark dark:text-brass-light">
          Try this
        </p>
        <h2 className="mt-2 font-display text-[28px] font-semibold leading-tight">{scene.title}</h2>
        <Reveal show={t >= 0.8} reduced={reduced}>
          <p className="mt-3 font-reading text-lg leading-snug">{scene.text}</p>
        </Reveal>
      </Reveal>
    </Frame>
  );
}
