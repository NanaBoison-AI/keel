import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { CardStack, type StackItem } from "../components/CardStack";
import { useToast } from "../components/Toast";
import { db, addFeedback, markSeen, saveProgress, toggleSave, undoLess } from "../lib/db";
import { useAllPacks, useLivePacks, useSettings } from "../lib/hooks";
import { Dots } from "./Progress";
import { WatchButton } from "../components/WatchButton";
import { suggestDecks } from "../lib/suggest";
import { useAffinity, useSavedIds } from "../lib/session";
import { releasedCards, weeklyTitle } from "../lib/release";
import { localDate } from "../lib/dates";
import { cardView } from "../lib/view";
import { playableWatch } from "../lib/watch";

export function Deck() {
  const { packId = "" } = useParams();
  const allPacks = useAllPacks();
  const livePacks = useLivePacks();
  const settings = useSettings();
  const affinity = useAffinity();
  const saved = useSavedIds();
  const toast = useToast();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const startCard = search.get("card");
  const today = localDate();
  const pack = allPacks?.find((p) => p.id === packId);
  // Only released cards are ever shown (Builder weeks unlock one card a day).
  const cards = useMemo(() => (pack ? releasedCards(pack, today) : []), [pack, today]);
  const progressRows = useLiveQuery(() => db.progress.toArray(), []);

  const [index, setIndex] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const init = useRef<string | null>(null);

  // Initial position: resume where the reader left off (restart if the deck was completed).
  useEffect(() => {
    // Re-initialise for a different deck, or a different ?card= link into the same deck.
    const initKey = `${pack?.id}|${startCard ?? ""}`;
    if (!pack || init.current === initKey) return;
    (async () => {
      const row = await db.progress.get(pack.id);
      init.current = initKey;
      setFinished(false);
      const visible = releasedCards(pack);
      const linked = startCard ? visible.findIndex((c) => c.id === startCard) : -1;
      setIndex(
        linked >= 0
          ? linked
          : row && !row.completedAt
            ? Math.max(0, Math.min(row.cardIndex, visible.length - 1))
            : 0,
      );
    })();
  }, [pack, startCard]);

  useEffect(() => {
    if (!pack || index === null || finished) return;
    if (!cards[index]) return;
    // Progress counts against the whole pack, so a Builder week isn't "complete" mid-week.
    void saveProgress(pack.id, index, pack.cards.length);
    void markSeen(cards[index].id);
  }, [pack, cards, index, finished]);

  const items: StackItem[] = useMemo(
    () => (pack ? cards.map((c) => ({ key: c.id, view: cardView(c, pack) })) : []),
    [pack, cards],
  );

  const onToggleSave = useCallback(
    (key: string) => {
      const card = pack?.cards.find((c) => c.id === key);
      if (card && pack) void toggleSave(card, pack);
    },
    [pack],
  );
  const onExpand = useCallback(
    (key: string) => {
      const card = pack?.cards.find((c) => c.id === key);
      if (card) void addFeedback(key, card.pillar, "expand");
    },
    [pack],
  );
  const onLess = useCallback(
    (key: string) => {
      const at = cards.findIndex((c) => c.id === key);
      const card = cards[at];
      if (!card) return;
      void addFeedback(key, card.pillar, "less");
      toast.show("We'll show less like this", {
        action: {
          label: "Undo",
          run: () => {
            void undoLess(key);
            setIndex(at);
          },
        },
      });
    },
    [cards, toast],
  );

  const nextDeck = useMemo(() => {
    if (!livePacks || !progressRows || !pack || !affinity) return undefined;
    const started = new Set(progressRows.map((r) => r.packId));
    started.add(pack.id);
    const recent = progressRows
      .slice()
      .sort((a, b) => (b.updatedAt ?? b.startedAt) - (a.updatedAt ?? a.startedAt))
      .map((r) => livePacks.find((p) => p.id === r.packId)?.pillar)
      .filter((p): p is NonNullable<typeof p> => !!p);
    return suggestDecks({
      packs: livePacks,
      weights: settings.weights,
      affinity,
      started,
      recentPillars: recent,
      count: 1,
    })[0];
  }, [livePacks, progressRows, pack, affinity, settings.weights]);

  if (allPacks === undefined) return <div className="h-full" aria-busy="true" />;
  // A pack with nothing released yet (next week's Builder pack) is treated as unavailable.
  if (!pack || cards.length === 0) {
    return (
      <div className="screen text-center">
        <p className="mt-16 font-reading text-lg">That deck isn't available.</p>
        <Link to="/library" className="btn btn-secondary mt-6">
          Back to Library
        </Link>
      </div>
    );
  }
  if (index === null) return <div className="h-full" aria-busy="true" />;

  if (finished) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8 text-center">
        <h2 className="font-display text-3xl font-semibold">Deck complete.</h2>
        <p className="mt-3 max-w-sm font-reading text-ink/70 dark:text-paper/70">
          You've finished <em>{pack.title}</em>. The recap is saved in your reading history; save
          any card to keep it in your Notebook.
        </p>
        <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
          {nextDeck && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setFinished(false);
                setIndex(null);
                init.current = null;
                navigate(`/deck/${nextDeck.id}`);
              }}
            >
              Next deck: {nextDeck.title}
            </button>
          )}
          <Link to="/journey" className="btn btn-secondary">
            Back to Journey
          </Link>
          <button
            className="btn btn-secondary"
            onClick={() => {
              setFinished(false);
              setIndex(0);
            }}
          >
            Read again
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              setFinished(false);
              setIndex(cards.length - 1);
            }}
          >
            Back to the last card
          </button>
        </div>
      </div>
    );
  }

  return (
    <CardStack
      items={items}
      index={index}
      onIndexChange={setIndex}
      onFinish={() => {
        void saveProgress(pack.id, cards.length - 1, pack.cards.length);
        setFinished(true);
      }}
      isSaved={(k) => saved.has(k)}
      onToggleSave={onToggleSave}
      onExpand={onExpand}
      onLess={onLess}
      onWatch={playableWatch(pack) ? () => navigate(`/watch/${pack.id}`) : undefined}
      header={
        <div>
          <div className="flex items-center gap-3 px-5 pt-1 font-sans text-xs text-ink/70 dark:text-paper/70">
            <Link to="/journey" className="flex min-h-[32px] min-w-0 flex-1 items-center">
              <span className="truncate">
                ← {pack.type === "build" ? weeklyTitle(pack) : pack.title}
              </span>
            </Link>
            <WatchButton pack={pack} className="min-h-[36px] text-xs" />
          </div>
          <Dots total={cards.length} index={index} />
        </div>
      }
    />
  );
}
