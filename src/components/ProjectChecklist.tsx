import { useLiveQuery } from "dexie-react-hooks";
import type { Project } from "../../schema/content";
import { db, toggleProjectStep } from "../lib/db";
import { Bar } from "../app/Progress";
import { Check } from "./icons";

export const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-2 mt-5 font-sans text-xs font-semibold uppercase tracking-wider text-ink/70 dark:text-paper/70">
    {children}
  </h3>
);

/** Ticked lines for one card (stored in `projectChecks`, keyed by card id). */
export function useChecks(cardId: string): Set<number> {
  const row = useLiveQuery(() => db.projectChecks.get(cardId), [cardId]);
  return new Set(row?.checkedSteps ?? []);
}

/**
 * Checkable lines with large touch targets, saved on this device. `offset` lets one card hold
 * several lists in the same row (e.g. the go/no-go's two lists).
 */
export function CheckList({
  cardId,
  items,
  checked,
  offset = 0,
  srLabel = "Step",
  strike = true,
}: {
  cardId: string;
  items: string[];
  checked: Set<number>;
  offset?: number;
  srLabel?: string;
  strike?: boolean;
}) {
  return (
    <ol className="mt-3 space-y-2">
      {items.map((text, i) => {
        const key = offset + i;
        const on = checked.has(key);
        return (
          <li key={key}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              data-nogesture
              onClick={(e) => {
                e.stopPropagation();
                void toggleProjectStep(cardId, key);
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
                className={`leading-[1.5] ${on && strike ? "text-ink/60 line-through dark:text-paper/60" : "text-ink/90 dark:text-paper/90"}`}
              >
                <span className="sr-only">
                  {srLabel} {i + 1}:{" "}
                </span>
                {text}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** "3 of 7 steps" with a bar, for a list of steps on one card. */
export function StepsProgress({ done, total }: { done: number; total: number }) {
  return (
    <>
      <div className="mt-5 flex items-center justify-between font-sans text-sm">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink/70 dark:text-paper/70">
          Steps
        </span>
        <span className="tabular-nums text-ink/70 dark:text-paper/70" aria-live="polite">
          {done} of {total} steps
        </span>
      </div>
      <Bar value={total ? done / total : 0} className="mt-2" />
    </>
  );
}

/**
 * Saturday's card: the Builder weekend project, or the Earn weekend sprint. Goal, stack/tools,
 * a checklist kept on this device, done-when, stretch goals and teardown.
 */
export function ProjectChecklist({
  cardId,
  project,
  variant = "builder",
}: {
  cardId: string;
  project: Project;
  variant?: "builder" | "earn";
}) {
  const checked = useChecks(cardId);
  const done = project.steps.filter((_, i) => checked.has(i)).length;
  const stackLabel = variant === "earn" ? "Tools" : "Stack";

  return (
    <section className="mt-5 font-reading" data-testid="project">
      <p className="font-sans text-sm font-semibold text-sea-dark dark:text-sea-light">
        {variant === "earn" ? "Weekend sprint (~10 h)" : "Weekend project"}
      </p>
      <SectionTitle>Goal</SectionTitle>
      <p className="leading-[1.6] text-ink/90 dark:text-paper/90">{project.goal}</p>

      <SectionTitle>{stackLabel}</SectionTitle>
      <ul className="flex flex-wrap gap-2" aria-label={stackLabel}>
        {project.stack.map((s) => (
          <li
            key={s}
            className="rounded-full bg-[#c9ebf2] px-3 py-1 font-sans text-sm text-[#1a5f72] dark:bg-[#17444f] dark:text-[#a5dbe8]"
          >
            {s}
          </li>
        ))}
      </ul>

      <StepsProgress done={done} total={project.steps.length} />
      <CheckList cardId={cardId} items={project.steps} checked={checked} />

      <SectionTitle>Done when</SectionTitle>
      <ul className="ml-5 list-disc space-y-1 leading-[1.6] text-ink/90 dark:text-paper/90">
        {project.doneWhen.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>

      {project.stretch && project.stretch.length > 0 && (
        <>
          <SectionTitle>Stretch goals</SectionTitle>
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
