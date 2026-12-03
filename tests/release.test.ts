import { describe, expect, it } from "vitest";
import type { Card, Pack } from "../schema/content";
import {
  addDays,
  dayName,
  isoWeekId,
  mondayOf,
  mondayOfIsoWeek,
  weekdayIndex,
} from "../src/lib/dates";
import {
  applyBuilder,
  builderCardFor,
  buildWeekLabel,
  currentBuildPack,
  hasReleasedCards,
  isReleased,
  releasedCards,
} from "../src/lib/release";
import { buildDailyStack, DEFAULT_WEIGHTS } from "../src/lib/mix";

describe("dates", () => {
  it("ISO weeks, including year boundaries", () => {
    expect(isoWeekId("2026-12-03")).toBe("2026-w49");
    expect(isoWeekId("2027-01-01")).toBe("2026-w53");
    expect(isoWeekId("2026-01-01")).toBe("2026-w01");
    expect(isoWeekId("2025-12-29")).toBe("2026-w01");
    expect(isoWeekId("2021-01-03")).toBe("2020-w53");
    expect(mondayOfIsoWeek(2026, 53)).toBe("2026-12-28");
    expect(mondayOfIsoWeek(2027, 1)).toBe("2027-01-04");
    expect(mondayOfIsoWeek(2025, 1)).toBe("2024-12-30");
  });
  it("mondays, weekdays and day arithmetic", () => {
    expect(mondayOf("2026-12-03")).toBe("2026-11-30");
    expect(mondayOf("2026-11-30")).toBe("2026-11-30");
    expect(mondayOf("2026-12-06")).toBe("2026-11-30");
    expect(weekdayIndex("2026-12-06")).toBe(6);
    expect(addDays("2026-12-28", 6)).toBe("2027-01-03");
    expect(dayName("2026-12-03")).toBe("Thu");
  });
});

const card = (id: string, over: Partial<Card> = {}): Card => ({
  id,
  pillar: "mentor",
  format: "idea",
  hook: `Hook for ${id}`,
  body: "Body that is long enough.",
  mixable: false,
  version: 1,
  ...over,
});
const MONDAY = "2026-11-30";
const buildPack = (weekOf = MONDAY, id = "build-2026-w49"): Pack => ({
  schemaVersion: 1,
  id,
  type: "build",
  title: "LLM APIs in practice",
  pillar: "mentor",
  origin: "ai",
  publicDomain: false,
  summary: "s",
  estMinutes: 6,
  version: 1,
  createdAt: weekOf,
  updatedAt: weekOf,
  weekOf,
  topicId: "llm-apis-in-practice",
  cards: Array.from({ length: 7 }, (_, i) =>
    card(`${id}-0${i + 1}`, { releaseOn: addDays(weekOf, i) }),
  ),
});
const bookPack = (id: string, pillar: Card["pillar"] = "family"): Pack => ({
  schemaVersion: 1,
  id,
  type: "standalone",
  title: id,
  pillar,
  origin: "source",
  publicDomain: false,
  summary: "s",
  estMinutes: 3,
  version: 1,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  cards: ["idea", "story", "fact", "challenge", "reflection", "conversation"].map((f, i) =>
    card(`${id}-${i}`, { pillar, format: f as Card["format"], mixable: true }),
  ),
});

describe("isReleased / releasedCards", () => {
  const p = buildPack();
  it("cards without releaseOn are always released", () =>
    expect(isReleased(card("x"), "2000-01-01")).toBe(true));
  it("a card is released on its day and after, never before", () => {
    expect(isReleased(p.cards[3], "2026-12-02")).toBe(false);
    expect(isReleased(p.cards[3], "2026-12-03")).toBe(true);
    expect(isReleased(p.cards[3], "2026-12-25")).toBe(true);
  });
  it("on Thursday, Mon–Thu are visible and Fri–Sun are not", () => {
    expect(releasedCards(p, "2026-12-03").map((c) => c.id.slice(-2))).toEqual([
      "01",
      "02",
      "03",
      "04",
    ]);
  });
  it("next week's pack has nothing released yet", () => {
    expect(hasReleasedCards(buildPack("2026-12-07", "build-2026-w50"), "2026-12-05")).toBe(false);
    expect(hasReleasedCards(buildPack(), "2026-12-05")).toBe(true);
  });
  it("finds today's Builder card and this week's pack", () => {
    const packs = [bookPack("family"), buildPack(), buildPack("2026-12-07", "build-2026-w50")];
    expect(builderCardFor(packs, "2026-12-03")?.card.id).toBe("build-2026-w49-04");
    expect(builderCardFor(packs, "2026-11-29")).toBeNull();
    expect(currentBuildPack(packs, "2026-12-06")?.id).toBe("build-2026-w49");
    expect(currentBuildPack(packs, "2026-12-07")?.id).toBe("build-2026-w50");
    expect(buildWeekLabel({ id: "build-2026-w50" })).toBe("Week 50");
  });
});

describe("mix never uses Builder packs or unreleased cards", () => {
  it("excludes type build entirely, even with mixable cards", () => {
    const b = buildPack();
    b.cards = b.cards.map((c) => ({ ...c, mixable: true, pillar: "mentor" }));
    const s = buildDailyStack({
      date: "2026-12-03",
      packs: [bookPack("family"), b],
      weights: { ...DEFAULT_WEIGHTS, mentor: 100 },
      size: 12,
    });
    expect(s.length).toBeGreaterThan(0);
    expect(s.some((r) => r.packId === b.id)).toBe(false);
  });
  it("skips any card whose releaseOn is in the future", () => {
    const p = bookPack("family");
    p.cards = p.cards.map((c, i) => (i < 3 ? { ...c, releaseOn: "2026-12-31" } : c));
    const s = buildDailyStack({
      date: "2026-12-03",
      packs: [p],
      weights: DEFAULT_WEIGHTS,
      size: 12,
    });
    expect(s.map((r) => r.cardId).sort()).toEqual(["family-3", "family-4", "family-5"]);
  });
});

describe("applyBuilder (pinning today's Builder card)", () => {
  const isB = (_: string, packId: string) => packId.startsWith("build-");
  const fresh = { cardIds: ["a", "b", "c"], packIds: ["p", "p", "p"], position: 0 };
  const builder = { cardId: "build-2026-w49-04", packId: "build-2026-w49" };

  it("a fresh stack gets the Builder card first, as an extra card (12 + 1)", () => {
    const s = applyBuilder(fresh, builder, isB);
    expect(s.cardIds).toEqual(["build-2026-w49-04", "a", "b", "c"]);
    expect(s.position).toBe(0);
  });
  it("late sync: inserted at the reader's position, so it's the next card they see", () => {
    const s = applyBuilder({ ...fresh, position: 2 }, builder, isB);
    expect(s.cardIds).toEqual(["a", "b", "build-2026-w49-04", "c"]);
    expect(s.position).toBe(2);
  });
  it("late sync after finishing the stack: it becomes the next card instead of 'done'", () => {
    const s = applyBuilder({ ...fresh, position: 3 }, builder, isB);
    expect(s.cardIds).toEqual(["a", "b", "c", "build-2026-w49-04"]);
    expect(s.position).toBe(3);
  });
  it("never duplicates it, and returns the same object when nothing changes", () => {
    const once = applyBuilder({ ...fresh, position: 1 }, builder, isB);
    const twice = applyBuilder({ ...once, position: 3 }, builder, isB);
    expect(twice.cardIds.filter((id) => id === builder.cardId)).toHaveLength(1);
    const same = { ...once };
    expect(applyBuilder(same, builder, isB)).toBe(same);
  });
  it("switching the track off removes it and keeps the reader's place", () => {
    const withB = {
      cardIds: ["build-2026-w49-04", "a", "b", "c"],
      packIds: ["build-2026-w49", "p", "p", "p"],
      position: 2,
    };
    const s = applyBuilder(withB, null, isB);
    expect(s.cardIds).toEqual(["a", "b", "c"]);
    expect(s.position).toBe(1); // still on "b"
  });
  it("no Builder card today and none in the stack: unchanged", () => {
    expect(applyBuilder(fresh, null, isB)).toBe(fresh);
  });
});
