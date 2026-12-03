import { useLiveQuery } from "dexie-react-hooks";
import type { Project } from "../../schema/content";
import { db, toggleProjectStep } from "../lib/db";
import { Bar } from "../app/Progress";
import { Check } from "./icons";

const H = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-2 mt-5 font-sans text-xs font-semibold uppercase tracking-wider text-ink/70 dark:text-paper/70">
    {children}
  </h3>
);

/** Saturday's weekend project: goal, stack, a checklist kept on this device, and done-when. */
export function ProjectChecklist({ cardId, project }: { cardId: string; project: Project }) {
  const row = useLiveQuery(() => db.projectChecks.get(cardId), [cardId]);
  const checked = new Set(row?.checkedSteps ?? []);
  const done = project.steps.filter((_, i) => checked.has(i)).length;

  return (
    <section className="mt-5 font-reading" data-testid="project">
      <H>Goal</H>
      <p className="leading-[1.6] text-ink/90 dark:text-paper/90">{project.goal}</p>

      <H>Stack</H>
      <ul className="flex flex-wrap gap-2" aria-label="Stack">
        {project.stack.map((s) => (
          <li
            key={s}
            className="rounded-full bg-[#c9ebf2] px-3 py-1 font-sans text-sm text-[#1a5f72] dark:bg-[#17444f] dark:text-[#a5dbe8]"
          >
            {s}
          </li>
        ))}
      </ul>

      <div className="mt-5 flex items-center justify-between font-sans text-sm">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink/70 dark:text-paper/70">
          Steps
        </span>
        <span className="tabular-nums text-ink/70 dark:text-paper/70" aria-live="polite">
          {done} of {project.steps.length} steps
        </span>
      </div>
      <Bar value={done / project.steps.length} className="mt-2" />
      <ol className="mt-3 space-y-2">
        {project.steps.map((step, i) => {
          const on = checked.has(i);
          return (
            <li key={i}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                data-nogesture
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleProjectStep(cardId, i);
                }}
                className="flex min-h-[48px] w-full items-start gap-3 rounded-xl px-2 py-2 text-left active:bg-ink/5 dark:active:bg-paper/10"
              >
                <span
                  aria-hidden
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${
                    on
                      ? "border-sea bg-sea text-white dark:border-sea-light dark:bg-sea-light dark:text-ink"
                      : "border-ink/30 dark:border-paper/40"
                  }`}
                >
                  {on && <Check width={18} height={18} />}
                </span>
                <span
                  className={`leading-[1.5] ${on ? "text-ink/60 line-through dark:text-paper/60" : "text-ink/90 dark:text-paper/90"}`}
                >
                  <span className="sr-only">Step {i + 1}: </span>
                  {step}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <H>Done when</H>
      <ul className="ml-5 list-disc space-y-1 leading-[1.6] text-ink/90 dark:text-paper/90">
        {project.doneWhen.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>

      {project.stretch && project.stretch.length > 0 && (
        <>
          <H>Stretch goals</H>
          <ul className="ml-5 list-disc space-y-1 leading-[1.6] text-ink/90 dark:text-paper/90">
            {project.stretch.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </>
      )}

      {project.teardown && (
        <p className="mt-5 rounded-xl border border-brass/40 bg-brass/10 p-3 font-sans text-sm leading-[1.5] text-ink/90 dark:text-paper/90">
          <strong>Teardown:</strong> {project.teardown}
        </p>
      )}
    </section>
  );
}
