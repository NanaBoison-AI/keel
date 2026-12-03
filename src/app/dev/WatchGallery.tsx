import { useNavigate, useSearchParams } from "react-router";
import { WatchPlayer } from "../Watch";
import { WORST_CASE_WATCH } from "../../lib/watchSamples";

/**
 * Dev only (/dev/watch-gallery): plays every scene type with worst-case (max-length) text.
 * `?scene=<id>` starts at that scene; `&t=<seconds>` starts that far in; `&paused=1` starts paused.
 */
export function WatchGallery() {
  const [q] = useSearchParams();
  const navigate = useNavigate();
  const at = Math.max(
    0,
    WORST_CASE_WATCH.scenes.findIndex((s) => s.id === q.get("scene")),
  );
  return (
    <WatchPlayer
      key={q.toString()}
      watch={WORST_CASE_WATCH}
      title="Watch gallery · worst-case text"
      startIndex={at}
      startElapsedMs={Number(q.get("t") ?? 0) * 1000}
      startPaused={q.get("paused") === "1"}
      onExit={() => navigate("/")}
      onOpenCard={() => {}}
      onReadDeck={() => {}}
      onToggleRecap={() => {}}
    />
  );
}
