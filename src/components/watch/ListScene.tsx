import type { Scene } from "../../../schema/content";
import { revealCount } from "../../lib/watch";
import { Frame, Reveal, SceneTitle, type SceneProps } from "./kit";

export function ListScene({ scene, t, reduced }: SceneProps<Extract<Scene, { type: "list" }>>) {
  const shown = revealCount(t, scene.items.length, scene.duration, 0.8);
  const long = scene.items.join("").length > 240;
  return (
    <Frame>
      <Reveal show reduced={reduced}>
        <SceneTitle text={scene.title} />
      </Reveal>
      <ul className={long ? "space-y-2.5" : "space-y-3.5"}>
        {scene.items.map((item, i) => (
          <li key={i}>
            <Reveal show={i < shown} reduced={reduced} from="left" className="flex gap-3">
              <span aria-hidden className="mt-[0.55em] h-2 w-2 shrink-0 rounded-full bg-brass" />
              <span className={`font-reading leading-snug ${long ? "text-base" : "text-lg"}`}>
                {item}
              </span>
            </Reveal>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
