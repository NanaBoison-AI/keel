import type { SceneProps } from "./kit";
import { TitleScene } from "./TitleScene";
import { StatementScene } from "./StatementScene";
import { ListScene } from "./ListScene";
import { CompareScene } from "./CompareScene";
import { NumberScene } from "./NumberScene";
import { FlowScene } from "./FlowScene";
import { CycleScene } from "./CycleScene";
import { TimelineScene } from "./TimelineScene";
import { ChartScene } from "./ChartScene";
import { QuoteScene } from "./QuoteScene";
import { ActionScene } from "./ActionScene";
import { RecapScene } from "./RecapScene";

/** Renders one scene with its template. */
export function SceneView({ scene, t, reduced }: SceneProps) {
  const p = { t, reduced };
  switch (scene.type) {
    case "title":
      return <TitleScene scene={scene} {...p} />;
    case "statement":
      return <StatementScene scene={scene} {...p} />;
    case "list":
      return <ListScene scene={scene} {...p} />;
    case "compare":
      return <CompareScene scene={scene} {...p} />;
    case "number":
      return <NumberScene scene={scene} {...p} />;
    case "flow":
      return <FlowScene scene={scene} {...p} />;
    case "cycle":
      return <CycleScene scene={scene} {...p} />;
    case "timeline":
      return <TimelineScene scene={scene} {...p} />;
    case "chart":
      return <ChartScene scene={scene} {...p} />;
    case "quote":
      return <QuoteScene scene={scene} {...p} />;
    case "action":
      return <ActionScene scene={scene} {...p} />;
    case "recap":
      return <RecapScene scene={scene} {...p} />;
  }
}
