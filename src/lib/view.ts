import type { Card, Pack } from "../../schema/content";
import type { CardView } from "../components/Card";

/** What a card shows, given the pack it belongs to. Used by every screen that renders cards. */
export function cardView(card: Card, pack: Pack, opts: { fromDeck?: boolean } = {}): CardView {
  const weekly =
    pack.type === "build"
      ? {
          track: pack.track ?? ("builder" as const),
          title: pack.title,
          day: pack.cards.findIndex((c) => c.id === card.id) + 1,
          stage: pack.stage,
          // Cards without their own source link to the week's sources list.
          sourceUrl: card.source?.url ?? pack.sources?.[0]?.url,
        }
      : undefined;
  return {
    card,
    cardId: card.id,
    pillar: card.pillar,
    packId: pack.id,
    packTitle: pack.title,
    fromDeck: !weekly && opts.fromDeck,
    origin: pack.origin,
    weekly,
  };
}
