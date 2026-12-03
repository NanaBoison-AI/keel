import type { Card, Pack } from "../../schema/content";
import { localDate, mondayOf } from "./dates";

/**
 * Builder cards are released one a day. A card is visible only once its `releaseOn` date has
 * arrived on the device (local date). Cards without `releaseOn` are always released.
 * Every screen that shows cards must go through this.
 */
export function isReleased(card: Pick<Card, "releaseOn">, today: string = localDate()): boolean {
  return !card.releaseOn || card.releaseOn <= today;
}

export function releasedCards(pack: Pack, today: string = localDate()): Card[] {
  return pack.cards.filter((c) => isReleased(c, today));
}

/** A pack with nothing released yet (e.g. next week's Builder pack) is hidden entirely. */
export function hasReleasedCards(pack: Pack, today: string = localDate()): boolean {
  return pack.cards.some((c) => isReleased(c, today));
}

export const isBuildPack = (p: Pick<Pack, "type">) => p.type === "build";

/** Mentor's weekly tracks, in the order their cards are pinned on Today. */
export type Track = "builder" | "earn";
export const TRACKS: Track[] = ["builder", "earn"];
/** A build pack's track; packs written before the Earn track have none and are Builder weeks. */
export const trackOf = (p: Pick<Pack, "track">): Track => p.track ?? "builder";

export interface Pinned {
  card: Card;
  pack: Pack;
  track: Track;
}

/** Today's pinned cards: for each track in order, the card whose `releaseOn` is exactly today. */
export function pinnedCardsFor(
  packs: Pack[],
  today: string = localDate(),
  tracks: Track[] = TRACKS,
): Pinned[] {
  const out: Pinned[] = [];
  for (const track of tracks) {
    for (const pack of packs) {
      if (!isBuildPack(pack) || trackOf(pack) !== track) continue;
      const card = pack.cards.find((c) => c.releaseOn === today);
      if (card) {
        out.push({ card, pack, track });
        break;
      }
    }
  }
  return out;
}

/** Today's Builder card (kept for callers that only need the Builder track). */
export function builderCardFor(
  packs: Pack[],
  today: string = localDate(),
): { card: Card; pack: Pack } | null {
  return pinnedCardsFor(packs, today, ["builder"])[0] ?? null;
}

/** The track's pack for the week containing `today`, if any. */
export function currentWeekPack(
  packs: Pack[],
  track: Track,
  today: string = localDate(),
): Pack | null {
  const monday = mondayOf(today);
  return packs.find((p) => isBuildPack(p) && trackOf(p) === track && p.weekOf === monday) ?? null;
}

/** This week's Builder pack, if any. */
export function currentBuildPack(packs: Pack[], today: string = localDate()): Pack | null {
  return currentWeekPack(packs, "builder", today);
}

/** "Week 50" from a weekly pack id like "build-2026-w50". */
export function buildWeekLabel(pack: Pick<Pack, "id">): string {
  const m = /-w(\d{2})$/.exec(pack.id);
  return m ? `Week ${Number(m[1])}` : "Build week";
}

/** How a weekly pack is titled: "Week 50 · <topic>" (Builder) or "<model> · Week 2 of 4" (Earn). */
export function weeklyTitle(pack: Pack): string {
  if (trackOf(pack) === "earn") return `${pack.title} · Week ${pack.stage ?? 1} of 4`;
  return `${buildWeekLabel(pack)} · ${pack.title}`;
}

export interface DailyState {
  cardIds: string[];
  packIds: string[];
  position: number;
}

type Ref = { cardId: string; packId: string };

/**
 * Pin today's track cards (Builder, then Earn) into the day's stack.
 * - Missing pins are inserted, in track order, at the reader's current position, so they're the
 *   next cards they see (position 0 for a fresh stack, i.e. first; mid-way after a late sync).
 *   If an earlier track's pin is already waiting at that position, they go right after it.
 * - Pins already in the stack are left alone (never duplicated).
 * - Pinned cards that shouldn't be there any more (a track switched off) are removed, keeping
 *   the reader's place.
 * Returns the same object when nothing changes.
 */
export function applyPinned(
  state: DailyState,
  pins: Ref[],
  isPinnedCard: (cardId: string, packId: string) => boolean,
): DailyState {
  let cardIds = state.cardIds;
  let packIds = state.packIds;
  let position = state.position;
  let changed = false;
  const wanted = new Set(pins.map((p) => p.cardId));

  for (let i = cardIds.length - 1; i >= 0; i--) {
    if (!isPinnedCard(cardIds[i], packIds[i]) || wanted.has(cardIds[i])) continue;
    cardIds = [...cardIds.slice(0, i), ...cardIds.slice(i + 1)];
    packIds = [...packIds.slice(0, i), ...packIds.slice(i + 1)];
    if (i < position) position--;
    changed = true;
  }

  const missing = pins.filter((p) => !cardIds.includes(p.cardId));
  if (missing.length) {
    position = Math.min(Math.max(position, 0), cardIds.length);
    // Insert at the reader's position, but after any earlier-track pins waiting right there,
    // so the order stays Builder, then Earn (e.g. packs that arrive one by one on first launch).
    const order = new Map(pins.map((p, i) => [p.cardId, i]));
    const firstMissing = order.get(missing[0].cardId)!;
    let at = position;
    while (at < cardIds.length && (order.get(cardIds[at]) ?? Infinity) < firstMissing) at++;
    cardIds = [...cardIds.slice(0, at), ...missing.map((p) => p.cardId), ...cardIds.slice(at)];
    packIds = [...packIds.slice(0, at), ...missing.map((p) => p.packId), ...packIds.slice(at)];
    changed = true;
  }

  return changed ? { cardIds, packIds, position } : state;
}

/** Single-track form of `applyPinned`, for the Builder card alone. */
export function applyBuilder(
  state: DailyState,
  builder: Ref | null,
  isBuilderCard: (cardId: string, packId: string) => boolean,
): DailyState {
  return applyPinned(state, builder ? [builder] : [], isBuilderCard);
}
