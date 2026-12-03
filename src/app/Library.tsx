import { useState } from "react";
import { Link } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { PILLARS } from "../lib/mix";
import { PILLAR_SHORT } from "../lib/pillars";
import { db } from "../lib/db";
import { useLivePacks } from "../lib/hooks";
import { PillarChip } from "../components/PillarChip";
import { Bar } from "./Progress";
import { WatchButton } from "../components/WatchButton";
import type { Pack, PackType, PillarId } from "../../schema/content";
import { hasReleasedCards, releasedCards, trackOf, weeklyTitle } from "../lib/release";
import { localDate } from "../lib/dates";

/** Library type filter: pack types, with Mentor's weekly packs split by track. */
type TypeFilter = Exclude<PackType, "build"> | "all" | "build" | "earn";

const TYPES: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All types" },
  { id: "book", label: "Books" },
  { id: "series", label: "Series" },
  { id: "standalone", label: "Standalone" },
  { id: "briefing", label: "Briefings" },
  { id: "build", label: "Build weeks" },
  { id: "earn", label: "Earn" },
];

const isEarn = (p: Pack) => p.type === "build" && trackOf(p) === "earn";
const matchesType = (p: Pack, t: TypeFilter) =>
  t === "all" ||
  (t === "earn" ? isEarn(p) : t === "build" ? p.type === "build" && !isEarn(p) : p.type === t);

const typeLabel = (p: Pack) =>
  p.type === "build"
    ? isEarn(p)
      ? "Earn week"
      : "Build week"
    : p.origin === "ai"
      ? "Lesson"
      : p.type;
const displayTitle = (p: Pack) => (p.type === "build" ? weeklyTitle(p) : p.title);

/**
 * Earn weeks are listed together, grouped by model (models in the order they started) and in
 * stage order within a model. They take the place of the first Earn week in the list.
 */
export function groupEarnWeeks(list: Pack[]): Pack[] {
  const earn = list.filter(isEarn);
  if (earn.length < 2) return list;
  const started = new Map<string, string>();
  for (const p of earn) {
    const k = p.modelId ?? "";
    const w = p.weekOf ?? "";
    if (!started.has(k) || w < started.get(k)!) started.set(k, w);
  }
  const sorted = [...earn].sort(
    (a, b) =>
      (started.get(a.modelId ?? "") ?? "").localeCompare(started.get(b.modelId ?? "") ?? "") ||
      (a.modelId ?? "").localeCompare(b.modelId ?? "") ||
      (a.stage ?? 0) - (b.stage ?? 0),
  );
  const first = list.findIndex(isEarn);
  const rest = list.filter((p) => !isEarn(p));
  return [...rest.slice(0, first), ...sorted, ...rest.slice(first)];
}

export function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-[40px] shrink-0 rounded-full border px-4 font-sans text-sm ${
        active
          ? "border-sea bg-sea text-white dark:border-brass dark:bg-brass dark:text-ink"
          : "border-ink/20 text-ink/80 dark:border-paper/25 dark:text-paper/80"
      }`}
    >
      {children}
    </button>
  );
}

export function Library() {
  const packs = useLivePacks();
  const progress = useLiveQuery(() => db.progress.toArray(), []);
  const [pillar, setPillar] = useState<PillarId | "all">("all");
  const [type, setType] = useState<TypeFilter>("all");

  if (!packs || !progress) return <div className="h-full" aria-busy="true" />;
  const prog = new Map(progress.map((r) => [r.packId, r]));
  const today = localDate();
  const shown = groupEarnWeeks(
    packs.filter(
      (p) =>
        // Next week's Builder/Earn pack stays hidden until its Monday.
        hasReleasedCards(p, today) &&
        (pillar === "all" || p.pillar === pillar) &&
        matchesType(p, type),
    ),
  );

  return (
    <div className="screen">
      <div
        className="-mx-5 mb-2 flex gap-2 overflow-x-auto px-5 pb-2"
        role="group"
        aria-label="Filter by type"
      >
        {TYPES.map((t) => (
          <FilterChip key={t.id} active={type === t.id} onClick={() => setType(t.id)}>
            {t.label}
          </FilterChip>
        ))}
      </div>
      <div
        className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-2"
        role="group"
        aria-label="Filter by pillar"
      >
        <FilterChip active={pillar === "all"} onClick={() => setPillar("all")}>
          All pillars
        </FilterChip>
        {PILLARS.map((p) => (
          <FilterChip key={p} active={pillar === p} onClick={() => setPillar(p)}>
            {PILLAR_SHORT[p]}
          </FilterChip>
        ))}
      </div>

      {shown.length === 0 && (
        <p className="mt-8 text-center font-reading text-ink/70 dark:text-paper/70">
          {packs.length === 0
            ? "Nothing downloaded yet. Open Keel online once to fetch the reading."
            : "Nothing matches those filters."}
        </p>
      )}

      <ul className="space-y-3">
        {shown.map((p) => {
          const r = prog.get(p.id);
          const visible = releasedCards(p, today).length;
          const value = r
            ? r.completedAt
              ? 1
              : Math.min(r.cardIndex + 1, visible) / p.cards.length
            : 0;
          return (
            // The whole card opens the deck (a stretched link); the Watch button sits above it.
            <li key={p.id} className="card-surface relative active:opacity-80">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <PillarChip pillar={p.pillar} />
                  <span
                    className={`font-sans text-xs ${p.type === "build" ? "" : "capitalize"} text-ink/70 dark:text-paper/70`}
                  >
                    {typeLabel(p)}
                  </span>
                  {p.publicDomain && (
                    <span className="rounded-full border border-brass/50 px-2 py-0.5 font-sans text-[11px] text-sea dark:text-sea-light">
                      Public domain
                    </span>
                  )}
                </div>
                <h3 className="mt-2 font-display text-lg font-semibold leading-snug">
                  <Link
                    to={`/deck/${p.id}`}
                    className="before:absolute before:inset-0 before:rounded-3xl before:content-['']"
                  >
                    {displayTitle(p)}
                  </Link>
                </h3>
                <p className="font-sans text-xs text-ink/70 dark:text-paper/70">
                  {[
                    p.origin === "ai" ? "Written by Claude" : p.author,
                    p.origin === "ai" ? undefined : p.year && p.year > 0 ? p.year : undefined,
                    `${p.estMinutes} min`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-1 font-reading text-sm text-ink/75 dark:text-paper/75">
                  {p.summary}
                </p>
                {value > 0 && <Bar value={value} className="mt-3" />}
              </div>
              <WatchButton pack={p} className="relative mt-3" />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
