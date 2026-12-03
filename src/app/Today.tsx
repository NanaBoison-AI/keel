import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { CardStack, type StackItem } from "../components/CardStack";
import { useToast } from "../components/Toast";
import { Dots } from "./Progress";
import { db, addFeedback, markSeen, recentlySeenIds, toggleSave, undoLess } from "../lib/db";
import { localDate, useLivePacks, useSettingsState } from "../lib/hooks";
import { buildDailyStack } from "../lib/mix";
import { applyPinned, isReleased, pinnedCardsFor, TRACKS } from "../lib/release";
import { cardView } from "../lib/view";
import { cardIndex, useAffinity, useSavedIds } from "../lib/session";

export function DoneScreen({
  title = "You're done for today.",
  note,
  onBack,
}: {
  title?: string;
  note?: string;
  onBack?: () => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      <h2 className="font-display text-3xl font-semibold">{title}</h2>
      <p className="mt-3 max-w-sm font-reading text-ink/70 dark:text-paper/70">
        {note ?? "That's the stack. Nothing more to scroll. Come back tomorrow, or go deeper now."}
      </p>
      <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
        <Link to="/journey" className="btn btn-primary">
          Start a Journey
        </Link>
        <Link to="/notebook" className="btn btn-secondary">
          See what you saved
        </Link>
        {onBack && (
          <button className="btn btn-secondary" onClick={onBack}>
            Back to the last card
          </button>
        )}
      </div>
    </div>
  );
}

export function Today() {
  const packs = useLivePacks();
  const { settings, loaded: settingsLoaded } = useSettingsState();
  const affinity = useAffinity();
  const saved = useSavedIds();
  const toast = useToast();
  const navigate = useNavigate();
  const date = localDate();

  // The day's stack as stored ids; the visible cards are derived from it.
  const [row, setRow] = useState<{ cardIds: string[]; packIds: string[] } | null>(null);
  const [index, setIndex] = useState(0);
  const built = useRef(false);
  const [isBuilt, setIsBuilt] = useState(false);
  // Wait for the saved settings too, so the stack uses the reader's own weights and size.
  const ready = settingsLoaded && packs !== undefined && affinity !== undefined;

  const lookup = useMemo(() => cardIndex(packs ?? []), [packs]);

  // Today's Builder card (pinned on top of the normal stack), unless the track is switched off.
  // Today's pinned cards (Builder, then Earn), on top of the normal stack, for the tracks that are on.
  const pins = useMemo(() => {
    if (!packs) return [];
    const tracks = TRACKS.filter((t) =>
      t === "builder" ? settings.builderTrack : settings.earnTrack,
    );
    return pinnedCardsFor(packs, date, tracks).map((p) => ({
      cardId: p.card.id,
      packId: p.pack.id,
    }));
  }, [packs, settings.builderTrack, settings.earnTrack, date]);
  const isPinnedCard = useCallback(
    (cardId: string, packId: string) =>
      lookup.get(cardId)?.pack.type === "build" || /^(build|earn)-/.test(packId),
    [lookup],
  );

  /** Keep only cards that still exist and are released, so positions line up with what's shown. */
  const resolve = useCallback(
    (ids: string[], packIds: string[]) => {
      const out = { cardIds: [] as string[], packIds: [] as string[] };
      ids.forEach((id, i) => {
        const hit = lookup.get(id);
        if (!hit || hit.pack.id !== packIds[i] || !isReleased(hit.card, date)) return;
        out.cardIds.push(id);
        out.packIds.push(packIds[i]);
      });
      return out;
    },
    [lookup, date],
  );

  useEffect(() => {
    if (!ready || built.current) return;
    (async () => {
      const existing = await db.daily.get(date);
      if (existing) {
        const kept = resolve(existing.cardIds, existing.packIds);
        if (kept.cardIds.length > 0 || packs.length > 0) {
          const state = applyPinned(
            { ...kept, position: Math.min(existing.position, kept.cardIds.length) },
            pins,
            isPinnedCard,
          );
          if (state.cardIds.join() !== existing.cardIds.join()) {
            await db.daily.put({ date, ...state });
          }
          built.current = true;
          setIsBuilt(true);
          setRow({ cardIds: state.cardIds, packIds: state.packIds });
          setIndex(state.position);
          return;
        }
      }
      if (packs.length === 0) {
        setRow({ cardIds: [], packIds: [] });
        return; // wait for the first sync
      }
      const less = (await db.feedback.where("signal").equals("less").toArray()).map(
        (f) => f.cardId,
      );
      const stack = buildDailyStack({
        date,
        packs,
        weights: settings.weights,
        affinity,
        size: settings.stackSize,
        seen: await recentlySeenIds(),
        less,
      });
      // Pinned track cards go first, on top of the normal stack (12 + 1 per track).
      const state = applyPinned(
        { cardIds: stack.map((r) => r.cardId), packIds: stack.map((r) => r.packId), position: 0 },
        pins,
        isPinnedCard,
      );
      await db.daily.put({ date, ...state });
      built.current = true;
      setIsBuilt(true);
      setRow({ cardIds: state.cardIds, packIds: state.packIds });
      setIndex(state.position);
    })();
  }, [
    ready,
    packs,
    date,
    settings.weights,
    settings.stackSize,
    affinity,
    pins,
    isPinnedCard,
    resolve,
  ]);

  // Late sync (a track's pack arrives after the stack was built) or a track switched on/off:
  // insert it at the reader's position, so it's the next card they see, or take it out.
  useEffect(() => {
    if (!isBuilt || !row) return;
    const current = { ...row, position: index };
    const next = applyPinned(current, pins, isPinnedCard);
    if (next === current) return;
    let live = true;
    void (async () => {
      await db.daily.put({ date, ...next }); // store first; the stored row is the source of truth
      if (!live) return;
      setRow({ cardIds: next.cardIds, packIds: next.packIds });
      setIndex(next.position);
    })();
    return () => {
      live = false;
    };
  }, [isBuilt, row, index, pins, isPinnedCard, date]);

  const items: StackItem[] | null = useMemo(
    () =>
      row
        ? row.cardIds.flatMap((id) => {
            const hit = lookup.get(id);
            if (!hit || !isReleased(hit.card, date)) return [];
            return [
              {
                key: id,
                view: cardView(hit.card, hit.pack, {
                  fromDeck: hit.pack.type === "book" || hit.pack.type === "series",
                }),
              },
            ];
          })
        : null,
    [row, lookup, date],
  );

  const total = items?.length ?? 0;
  const done = items !== null && isBuilt && index >= total;

  // Persist position and mark cards as seen when shown.
  useEffect(() => {
    if (!items || !built.current) return;
    void db.daily.update(date, { position: index });
    if (items[index]) void markSeen(items[index].key);
  }, [index, items, date]);

  const onToggleSave = useCallback(
    (key: string) => {
      const hit = lookup.get(key);
      if (hit) void toggleSave(hit.card, hit.pack);
    },
    [lookup],
  );
  const onExpand = useCallback(
    (key: string) => {
      const hit = lookup.get(key);
      if (hit) void addFeedback(key, hit.card.pillar, "expand");
    },
    [lookup],
  );
  const onLess = useCallback(
    (key: string) => {
      const hit = lookup.get(key);
      if (!hit || !items) return;
      void addFeedback(key, hit.card.pillar, "less");
      const at = items.findIndex((i) => i.key === key);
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
    [lookup, items, toast],
  );

  if (items === null) return <div className="h-full" aria-busy="true" />;
  if (items.length === 0 && !isBuilt) {
    return (
      <DoneScreen
        title="Getting your reading ready"
        note="Keel downloads its reading the first time you open it online. After that it works anywhere, even without signal."
      />
    );
  }
  if (done)
    return (
      <DoneScreen
        note={total === 0 ? "There's nothing new to show today." : undefined}
        onBack={total > 0 ? () => setIndex(total - 1) : undefined}
      />
    );

  return (
    <CardStack
      items={items}
      index={index}
      onIndexChange={setIndex}
      onFinish={() => setIndex(total)}
      isSaved={(k) => saved.has(k)}
      onToggleSave={onToggleSave}
      onExpand={onExpand}
      onLess={onLess}
      onOpenBook={(key) => {
        const hit = lookup.get(key);
        if (!hit) return;
        navigate(`/deck/${hit.pack.id}`);
      }}
      header={<Dots total={total} index={index} />}
    />
  );
}
