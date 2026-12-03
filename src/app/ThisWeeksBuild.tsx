import { Link } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import type { Pack } from "../../schema/content";
import { db } from "../lib/db";
import { dayName } from "../lib/dates";
import { buildWeekLabel, isReleased, trackOf } from "../lib/release";
import { PillarChip } from "../components/PillarChip";
import { Bar } from "./Progress";

/**
 * Journey's "This week's build": the week's topic, the days released so far (each opens its card),
 * locked days as "Unlocks Thu" with no content, and from Saturday the weekend project's progress.
 */
export function ThisWeeksBuild({
  pack,
  today,
  label = "This week's build",
}: {
  pack: Pack;
  today: string;
  label?: string;
}) {
  const earn = trackOf(pack) === "earn";
  const projectCard = pack.cards.find((c) => c.format === "project" && c.project);
  const checks = useLiveQuery(
    () => (projectCard ? db.projectChecks.get(projectCard.id) : undefined),
    [projectCard?.id],
  );
  const projectOpen = projectCard && isReleased(projectCard, today);
  const steps = projectCard?.project?.steps.length ?? 0;
  const doneSteps = checks?.checkedSteps.filter((i) => i < steps).length ?? 0;

  return (
    <section className="card-surface" aria-label={label}>
      <div className="flex items-center justify-between gap-3">
        <PillarChip pillar="mentor" />
        <span className="font-sans text-xs text-ink/70 dark:text-paper/70">
          {earn ? `Week ${pack.stage ?? 1} of 4` : buildWeekLabel(pack)} · Written by Claude
        </span>
      </div>
      <h3 className="mt-2 font-display text-lg font-semibold leading-snug">{pack.title}</h3>
      <ol className="mt-2 divide-y divide-ink/10 dark:divide-paper/10">
        {pack.cards.map((c) => {
          const day = c.releaseOn ? dayName(c.releaseOn) : "";
          const isToday = c.releaseOn === today;
          if (!isReleased(c, today)) {
            return (
              <li
                key={c.id}
                className="flex min-h-[44px] items-center gap-3 font-sans text-sm text-ink/70 dark:text-paper/70"
              >
                <span className="w-9 shrink-0 font-semibold">{day}</span>
                <span>Unlocks {day}</span>
              </li>
            );
          }
          return (
            <li key={c.id}>
              <Link
                to={`/deck/${pack.id}?card=${c.id}`}
                className="flex min-h-[44px] items-center gap-3 py-1 font-sans text-sm active:opacity-70"
              >
                <span className="w-9 shrink-0 font-semibold text-sea dark:text-sea-light">
                  {day}
                </span>
                <span className="min-w-0 flex-1 truncate">{c.hook}</span>
                {isToday && (
                  <span className="shrink-0 rounded-full bg-brass/20 px-2 py-0.5 text-xs font-semibold text-ink dark:text-paper">
                    Today
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
      {projectOpen && projectCard && steps > 0 && (
        <Link
          to={`/deck/${pack.id}?card=${projectCard.id}`}
          className="mt-3 block rounded-xl bg-sea/10 p-3 font-sans text-sm active:opacity-80 dark:bg-sea-light/10"
        >
          <div className="flex justify-between">
            <span className="font-semibold">{earn ? "Weekend sprint" : "Weekend project"}</span>
            <span className="tabular-nums text-ink/70 dark:text-paper/70">
              {doneSteps} of {steps} steps
            </span>
          </div>
          <Bar value={doneSteps / steps} className="mt-2" />
        </Link>
      )}
    </section>
  );
}
