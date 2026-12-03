import type { Scene } from "../../../schema/content";
import { fit, Frame, muted, Reveal, type SceneProps } from "./kit";

export function QuoteScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "quote" }>>) {
  const size = fit(scene.text.length, [
    [90, "text-[30px] min-[400px]:text-[34px]"],
    [160, "text-2xl min-[400px]:text-[27px]"],
    [240, "text-xl min-[400px]:text-[22px]"],
  ]);
  return (
    <Frame>
      <Reveal show reduced={reduced} duration={0.8}>
        <span aria-hidden className="block font-display text-7xl leading-[0.6] text-brass">
          “
        </span>
        <blockquote className={`mt-2 font-display font-medium italic leading-[1.3] ${size}`}>
          {scene.text}
        </blockquote>
      </Reveal>
      <Reveal show={t >= 1.2} reduced={reduced}>
        <p className={`font-sans text-sm font-semibold ${muted}`}>— {scene.attribution}</p>
      </Reveal>
    </Frame>
  );
}
