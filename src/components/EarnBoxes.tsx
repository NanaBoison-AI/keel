import type { Decision, Economics, Task } from "../../schema/content";
import { CheckList, SectionTitle, StepsProgress, useChecks } from "./ProjectChecklist";

/** "About 2 h", "About 1.5 h", "About 45 min". */
export function aboutTime(minutes: number): string {
  if (minutes < 60) return `About ${minutes} min`;
  const h = Math.round((minutes / 60) * 2) / 2;
  return `About ${h} h`;
}

/** Earn weekday task: time estimate and the steps as a checklist (ticks saved on this device). */
export function TaskChecklist({ cardId, task }: { cardId: string; task: Task }) {
  const checked = useChecks(cardId);
  const done = task.steps.filter((_, i) => checked.has(i)).length;
  return (
    <section className="mt-5 font-reading" data-testid="task">
      <p className="font-sans text-sm font-semibold text-sea-dark dark:text-sea-light">
        Today's task · {aboutTime(task.minutes)}
      </p>
      <StepsProgress done={done} total={task.steps.length} />
      <CheckList cardId={cardId} items={task.steps} checked={checked} />
    </section>
  );
}

const ECONOMICS: [keyof Economics, string][] = [
  ["startupCost", "Startup cost"],
  ["timeToFirstSale", "Time to a first sale"],
  ["paymentRoute", "How you get paid"],
  ["commonFailure", "Usually fails because"],
  ["suits", "Suits"],
  ["notFor", "Not for"],
];

/** Stage 1 honesty box: the model's economics at a glance. Calm, not a warning. */
export function EconomicsBox({ economics }: { economics: Economics }) {
  return (
    <section
      className="mt-5 rounded-2xl border border-ink/10 bg-paper/70 p-4 font-sans dark:border-paper/10 dark:bg-ink/40"
      aria-label="The economics"
      data-testid="economics"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wider text-ink/70 dark:text-paper/70">
        The economics
      </h3>
      <dl className="mt-2 divide-y divide-ink/10 dark:divide-paper/10">
        {ECONOMICS.map(([key, label]) => (
          <div key={key} className="py-2">
            <dt className="text-xs font-semibold text-ink/70 dark:text-paper/70">{label}</dt>
            <dd className="mt-0.5 text-[15px] leading-[1.5] text-ink/90 dark:text-paper/90">
              {economics[key]}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Ticks for "Stop if…" are stored after the "Keep going if…" ones, in the same row. */
export const STOP_OFFSET = 100;

/** Stage 4 go/no-go: two checkable lists; the reader's ticks are saved like project steps. */
export function DecisionLists({ cardId, decision }: { cardId: string; decision: Decision }) {
  const checked = useChecks(cardId);
  return (
    <section className="mt-5 font-reading" data-testid="decision">
      <p className="font-sans text-sm font-semibold text-sea-dark dark:text-sea-light">
        Go or no-go
      </p>
      <SectionTitle>Keep going if…</SectionTitle>
      <CheckList
        cardId={cardId}
        items={decision.goIf}
        checked={checked}
        srLabel="Keep going if"
        strike={false}
      />
      <SectionTitle>Stop if…</SectionTitle>
      <CheckList
        cardId={cardId}
        items={decision.stopIf}
        checked={checked}
        offset={STOP_OFFSET}
        srLabel="Stop if"
        strike={false}
      />
    </section>
  );
}
