import type { Scene } from "../../../schema/content";
import { fit, Frame, muted, Reveal, type SceneProps } from "./kit";

export function TitleScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "title" }>>) {
  return (
    <Frame className="text-center">
      {scene.kicker && (
        <Reveal show reduced={reduced} from="down">
          <p
            className={`font-sans text-xs font-bold uppercase tracking-[0.18em] text-sea dark:text-sea-light`}
          >
            {scene.kicker}
          </p>
        </Reveal>
      )}
      <Reveal show reduced={reduced} from="scale" duration={0.8}>
        <h2
          className={`font-display font-semibold leading-[1.1] ${fit(scene.title.length, [
            [24, "text-5xl min-[400px]:text-6xl"],
            [48, "text-4xl min-[400px]:text-5xl"],
            [80, "text-[32px] min-[400px]:text-4xl"],
          ])}`}
        >
          {scene.title}
        </h2>
      </Reveal>
      <div aria-hidden className="mx-auto h-1 w-16 rounded-full bg-brass" />
      {scene.subtitle && (
        <Reveal show={t >= 0.9} reduced={reduced}>
          <p className={`font-reading text-lg leading-snug ${muted}`}>{scene.subtitle}</p>
        </Reveal>
      )}
    </Frame>
  );
}
