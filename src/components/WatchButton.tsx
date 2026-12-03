import { Link } from "react-router";
import type { Pack } from "../../schema/content";
import { playableWatch, watchMinutes } from "../lib/watch";
import { Play } from "./icons";

/** "Watch · 5 min": opens the pack's Watch. Renders nothing for packs without one. */
export function WatchButton({ pack, className = "" }: { pack: Pack; className?: string }) {
  const watch = playableWatch(pack);
  if (!watch) return null;
  const min = watchMinutes(watch);
  return (
    <Link
      to={`/watch/${pack.id}`}
      aria-label={`Watch ${pack.title}, ${min} min`}
      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-sea px-3.5 font-sans text-sm font-bold text-white active:bg-sea-dark dark:bg-brass dark:text-ink ${className}`}
    >
      <Play width={14} height={14} />
      Watch · {min} min
    </Link>
  );
}
