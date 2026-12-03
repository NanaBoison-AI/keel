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

/** Today's Builder card: the card of a build pack whose `releaseOn` is exactly today. */
export function builderCardFor(
  packs: Pack[],
  today: string = localDate(),
): { card: Card; pack: Pack } | null {
  for (const pack of packs) {
    if (!isBuildPack(pack)) continue;
    const card = pack.cards.find((c) => c.releaseOn === today);
    if (card) return { card, pack };
  }
  return null;
}

/** The build pack for the week containing `today`, if any. */
export function currentBuildPack(packs: Pack[], today: string = localDate()): Pack | null {
  const monday = mondayOf(today);
  return packs.find((p) => isBuildPack(p) && p.weekOf === monday) ?? null;
}

/** "Week 50" from a build pack id like "build-2026-w50". */
export function buildWeekLabel(pack: Pick<Pack, "id">): string {
  const m = /-w(\d{2})$/.exec(pack.id);
  return m ? `Week ${Number(m[1])}` : "Build week";
}

export interface DailyState {
  cardIds: string[];
  packIds: string[];
  position: number;
}

/**
 * Pin today's Builder card into the day's stack.
 * - Not in the stack yet: inserted at the reader's current position, so it's the next card they
 *   see (position 0 for a fresh stack, i.e. the first card; mid-way after a late sync).
 * - Already there: left alone (never duplicated).
 * - Builder cards that shouldn't be there (track switched off): removed, keeping the reader's place.
 * Returns the same object when nothing changes.
 */
export function applyBuilder(
  state: DailyState,
  builder: { cardId: string; packId: string } | null,
  isBuilderCard: (cardId: string, packId: string) => boolean,
): DailyState {
  let cardIds = state.cardIds;
  let packIds = state.packIds;
  let position = state.position;
  let changed = false;

  for (let i = cardIds.length - 1; i >= 0; i--) {
    const stale = isBuilderCard(cardIds[i], packIds[i]) && cardIds[i] !== builder?.cardId;
    if (!stale) continue;
    cardIds = [...cardIds.slice(0, i), ...cardIds.slice(i + 1)];
    packIds = [...packIds.slice(0, i), ...packIds.slice(i + 1)];
    if (i < position) position--;
    changed = true;
  }

  if (builder && !cardIds.includes(builder.cardId)) {
    const at = Math.min(Math.max(position, 0), cardIds.length);
    cardIds = [...cardIds.slice(0, at), builder.cardId, ...cardIds.slice(at)];
    packIds = [...packIds.slice(0, at), builder.packId, ...packIds.slice(at)];
    position = at;
    changed = true;
  }

  return changed ? { cardIds, packIds, position } : state;
}
