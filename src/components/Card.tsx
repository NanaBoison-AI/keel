import { Link } from "react-router";
import type { Card as CardT, PillarId } from "../../schema/content";
import { CodeBlock } from "./CodeBlock";
import { DecisionLists, EconomicsBox, TaskChecklist } from "./EarnBoxes";
import { Markdown } from "./Markdown";
import { ProjectChecklist } from "./ProjectChecklist";
import { PillarChip } from "./PillarChip";

export interface CardView {
  card: Pick<
    CardT,
    | "hook"
    | "body"
    | "deeper"
    | "quote"
    | "source"
    | "code"
    | "project"
    | "task"
    | "economics"
    | "decision"
  > & {
    format?: string;
  };
  cardId?: string;
  pillar: PillarId;
  packId: string;
  packTitle: string;
  /** Show "From <title> → Continue the book" (daily mix). */
  fromDeck?: boolean;
  /** "ai" = written by Claude (Mentor pillar). */
  origin?: "source" | "ai";
  /** Mentor weekly card (Builder or Earn): what to show in the footer. */
  weekly?: {
    track: "builder" | "earn";
    title: string; // Builder: topic; Earn: model
    day: number; // 1–7
    stage?: number; // Earn: week n of 4
    sourceUrl?: string;
  };
}

interface Props {
  view: CardView;
  expanded: boolean;
  onToggleExpand: () => void;
}

export function CardFace({ view, expanded, onToggleExpand }: Props) {
  const { card, cardId, pillar, packId, packTitle, fromDeck, origin, weekly } = view;
  return (
    <article className="flex h-full min-h-0 flex-col" data-testid="card">
      <div
        tabIndex={0}
        aria-label="Card text"
        className="min-h-0 flex-1 touch-pan-y overflow-y-auto px-5 pt-5 outline-none focus-visible:ring-2 focus-visible:ring-brass/60 [overscroll-behavior:contain]"
      >
        <div className="mx-auto max-w-[38em]">
          <h2 className="font-display text-[1.4em] font-semibold leading-snug text-ink dark:text-paper">
            {card.hook}
          </h2>
          <Markdown
            text={card.body}
            className="mt-5 font-reading leading-[1.6] text-ink/90 dark:text-paper/90"
          />
          {card.quote && (
            <blockquote className="mt-5 border-l-2 border-brass pl-4 font-reading italic leading-[1.6] text-ink/90 dark:text-paper/90">
              “{card.quote.text}”
              <footer className="mt-2 font-sans text-xs not-italic text-ink/70 dark:text-paper/70">
                {card.quote.attribution}
              </footer>
            </blockquote>
          )}
          {card.code && <CodeBlock language={card.code.language} snippet={card.code.snippet} />}
          {card.economics && <EconomicsBox economics={card.economics} />}
          {card.task && cardId && <TaskChecklist cardId={cardId} task={card.task} />}
          {card.project && cardId && (
            <ProjectChecklist
              cardId={cardId}
              project={card.project}
              variant={weekly?.track === "earn" ? "earn" : "builder"}
            />
          )}
          {card.decision && cardId && <DecisionLists cardId={cardId} decision={card.decision} />}
          {card.deeper && (
            <div className="mt-5">
              {expanded && (
                <Markdown
                  text={card.deeper}
                  className="border-t border-ink/10 pt-4 font-reading leading-[1.6] text-ink/90 dark:border-paper/15 dark:text-paper/90"
                />
              )}
              <button
                type="button"
                data-nogesture
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand();
                }}
                className="mt-2 min-h-[44px] font-sans text-sm font-semibold text-sea dark:text-sea-light"
              >
                {expanded ? "Show less" : "Read more"}
              </button>
            </div>
          )}
        </div>
        {/* Fade hints that more text sits below; end padding keeps the last line clear of it. */}
        <div className="pointer-events-none sticky bottom-0 -mx-5 h-8 bg-gradient-to-t from-white to-transparent dark:from-ink-800" />
      </div>
      <footer className="select-none px-5 pb-4 pt-1">
        <div className="mx-auto flex max-w-[38em] flex-wrap items-center gap-x-3 gap-y-1 font-sans text-xs text-ink/70 dark:text-paper/70">
          <PillarChip pillar={pillar} />
          {weekly ? (
            <>
              <Link
                to={`/deck/${packId}`}
                data-nogesture
                className="min-h-[32px] py-1.5 underline-offset-2 hover:underline"
              >
                {weekly.track === "earn"
                  ? `Earn · ${weekly.title} · Week ${weekly.stage ?? 1} of 4 · Day ${weekly.day} of 7 · Written by Claude`
                  : `Builder · ${weekly.title} · Day ${weekly.day} of 7 · Written by Claude`}
              </Link>
              {weekly.sourceUrl && (
                <a
                  href={weekly.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-nogesture
                  className="min-h-[32px] py-1.5 font-semibold text-sea underline underline-offset-2 dark:text-sea-light"
                >
                  Sources
                </a>
              )}
            </>
          ) : (
            <>
              <Link
                to={`/deck/${packId}`}
                data-nogesture
                className="min-h-[32px] max-w-[60%] truncate py-1.5 underline-offset-2 hover:underline"
              >
                {fromDeck ? (
                  <>
                    From <em>{packTitle}</em> → Continue
                  </>
                ) : (
                  packTitle
                )}
              </Link>
              {origin === "ai" ? (
                <span className="truncate">Written by Claude</span>
              ) : (
                card.source?.ref && <span className="truncate">{card.source.ref}</span>
              )}
            </>
          )}
        </div>
      </footer>
    </article>
  );
}
