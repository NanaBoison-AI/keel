import type { Scene } from "../../../schema/content";
import { revealCount } from "../../lib/watch";
import { Frame, Reveal, SceneTitle, type SceneProps } from "./kit";

type S = Extract<Scene, { type: "compare" }>;

export function CompareScene({ scene, t, reduced }: SceneProps<S>) {
  const { left, right } = scene;
  // Points reveal alternately: left 1, right 1, left 2, right 2…
  const order: ["left" | "right", number][] = [];
  for (let i = 0; i < Math.max(left.points.length, right.points.length); i++) {
    if (i < left.points.length) order.push(["left", i]);
    if (i < right.points.length) order.push(["right", i]);
  }
  const shown = revealCount(t, order.length, scene.duration, 1.1);
  const visible = (side: "left" | "right", i: number) =>
    order.findIndex(([s, j]) => s === side && j === i) < shown;
  const long = [...left.points, ...right.points].join("").length > 300;

  const col = (side: "left" | "right") => {
    const c = side === "left" ? left : right;
    return (
      <Reveal
        show
        reduced={reduced}
        from={side}
        duration={0.6}
        className={`min-w-0 flex-1 rounded-2xl border p-3 ${
          side === "left"
            ? "border-ink/15 bg-white/70 dark:border-paper/15 dark:bg-ink-800"
            : "border-sea/30 bg-sea/[0.07] dark:border-sea-light/30 dark:bg-sea-light/[0.08]"
        }`}
      >
        <h3
          className={`mb-2 font-sans text-sm font-extrabold uppercase tracking-wide ${
            side === "left" ? "text-ink/75 dark:text-paper/75" : "text-sea-dark dark:text-sea-light"
          }`}
        >
          {c.label}
        </h3>
        <ul className="space-y-2">
          {c.points.map((p, i) => (
            <li key={i}>
              <Reveal show={visible(side, i)} reduced={reduced} from="up">
                <p className={`font-reading leading-snug ${long ? "text-[13px]" : "text-[15px]"}`}>
                  {p}
                </p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Reveal>
    );
  };

  return (
    <Frame>
      {scene.title && (
        <Reveal show reduced={reduced}>
          <SceneTitle text={scene.title} />
        </Reveal>
      )}
      <div className="flex gap-3">
        {col("left")}
        {col("right")}
      </div>
    </Frame>
  );
}
