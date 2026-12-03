import { motion } from "motion/react";
import type { Scene } from "../../../schema/content";
import { fit, Frame, Reveal, type SceneProps } from "./kit";

export function StatementScene({
  scene,
  t,
  reduced,
}: SceneProps<Extract<Scene, { type: "statement" }>>) {
  const at = scene.emphasis ? scene.text.indexOf(scene.emphasis) : -1;
  const lit = t >= 0.9;
  const size = fit(scene.text.length, [
    [50, "text-4xl min-[400px]:text-[42px]"],
    [90, "text-[32px] min-[400px]:text-4xl"],
    [140, "text-[26px] min-[400px]:text-[30px]"],
  ]);
  return (
    <Frame>
      <Reveal show reduced={reduced} duration={0.7}>
        <p className={`font-display font-semibold leading-[1.2] ${size}`}>
          {at < 0 ? (
            scene.text
          ) : (
            <>
              {scene.text.slice(0, at)}
              <motion.span
                className="rounded-md bg-no-repeat px-0.5 [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, rgb(var(--watch-amber) / 0.45), rgb(var(--watch-amber) / 0.45))",
                  backgroundPosition: "0 88%",
                }}
                initial={{ backgroundSize: reduced ? "100% 0%" : "0% 45%" }}
                animate={{
                  backgroundSize: lit
                    ? reduced
                      ? "100% 45%"
                      : "100% 45%"
                    : reduced
                      ? "100% 0%"
                      : "0% 45%",
                }}
                transition={{ duration: reduced ? 0 : 0.7, ease: "easeOut" }}
              >
                {scene.emphasis}
              </motion.span>
              {scene.text.slice(at + scene.emphasis!.length)}
            </>
          )}
        </p>
      </Reveal>
    </Frame>
  );
}
