import { describe, expect, it } from "vitest";
import { validatePacks } from "../scripts/validate-lib";
import { WATCH_REQUIRED_FROM, Watch, watchSeconds } from "../schema/content";

type AnyObj = Record<string, unknown>;

const card = (packId: string, n: number, over: AnyObj = {}): AnyObj => ({
  id: `${packId}-${String(n).padStart(2, "0")}`,
  pillar: "character",
  format: "idea",
  hook: `Unique hook number ${packId} ${n} here`,
  body: "A body that is comfortably longer than twenty characters. It mentions 23 per cent.",
  mixable: true,
  version: 1,
  ...over,
});

/** A scene list: title, `middle` statements of `secs` seconds, recap. */
function scenes(middle: number, secs: number, extra: AnyObj[] = []): AnyObj[] {
  return [
    { id: "s-title", type: "title", duration: 6, title: "The title" },
    ...extra,
    ...Array.from({ length: middle }, (_, i) => ({
      id: `s-${i}`,
      type: "statement",
      duration: secs,
      text: `Statement number ${i} on the screen.`,
    })),
    { id: "s-recap", type: "recap", duration: 10, items: ["One", "Two", "Three"] },
  ];
}
const watch = (sc: AnyObj[]) => ({ version: 1, scenes: sc });
/** A valid book Watch: 18 scenes, 16 + 16×15 + ... seconds. */
const bookWatch = (extra: AnyObj[] = []) => watch(scenes(16 - extra.length, 15, extra));

function book(over: AnyObj = {}, cardOver?: (cards: AnyObj[]) => void): AnyObj {
  const cards: AnyObj[] = Array.from({ length: 12 }, (_, i) => card("demo", i + 1));
  cards[0] = card("demo", 1, { format: "hook", mixable: false });
  cards[4] = card("demo", 5, {
    format: "quote",
    quote: { text: "Short modern quote of a few words.", attribution: "A. Author" },
  });
  cards[11] = card("demo", 12, { format: "recap", mixable: false });
  cardOver?.(cards);
  return {
    schemaVersion: 1,
    id: "demo",
    type: "book",
    title: "Demo",
    author: "A. Author",
    year: 2000,
    pillar: "character",
    publicDomain: false,
    summary: "s",
    estMinutes: 9,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    watch: bookWatch(),
    cards,
    ...over,
  };
}

function lesson(over: AnyObj = {}): AnyObj {
  const m = (n: number, o: AnyObj = {}) => card("lesson", n, { pillar: "mentor", ...o });
  return {
    schemaVersion: 1,
    id: "lesson",
    type: "series",
    origin: "ai",
    title: "A lesson",
    pillar: "mentor",
    publicDomain: false,
    summary: "s",
    estMinutes: 5,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    watch: watch(scenes(6, 12)), // 8 scenes, 88 s
    cards: [
      m(1, { format: "hook", mixable: false }),
      m(2),
      m(3),
      m(4),
      m(5, { format: "challenge" }),
      m(6, { format: "recap", mixable: false }),
    ],
    ...over,
  };
}

function briefing(over: AnyObj = {}): AnyObj {
  const b = (n: number, o: AnyObj = {}) =>
    card("2026-w40", n, { pillar: "world", source: { url: "https://example.com/a" }, ...o });
  return {
    schemaVersion: 1,
    id: "2026-w40",
    type: "briefing",
    title: "The week",
    pillar: "world",
    summary: "s",
    estMinutes: 5,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    expiresAt: "2099-01-01",
    sources: [{ title: "A", url: "https://example.com/a" }],
    watch: watch(scenes(8, 12)), // 10 scenes, 112 s
    cards: [b(1, { format: "hook" }), b(2), b(3), b(4, { format: "recap" })],
    ...over,
  };
}

const FOLDER: Record<string, string> = {
  book: "books",
  series: "series",
  briefing: "briefings",
  standalone: "standalone",
  build: "builds",
};
const run = (raw: AnyObj) => {
  const folder = FOLDER[raw.type as string];
  return validatePacks([{ file: `${folder}/${raw.id}.json`, folder, raw }]).problems.map(
    (p) => p.rule,
  );
};
const has = (raw: AnyObj, text: string) => run(raw).some((r) => r.includes(text));
const withScene = (extra: AnyObj) => book({ watch: bookWatch([extra]) });

describe("watch: schema", () => {
  it("sums durations", () => {
    expect(watchSeconds(Watch.parse(bookWatch()))).toBe(6 + 16 * 15 + 10);
  });
  it("rejects a scene longer than its max length", () =>
    expect(
      has(withScene({ id: "x", type: "statement", duration: 5, text: "x".repeat(141) }), "schema"),
    ).toBe(true));
  it("rejects a recap without exactly three items", () =>
    expect(
      has(
        book({
          watch: watch([
            ...scenes(16, 15).slice(0, -1),
            { id: "r", type: "recap", duration: 9, items: ["a", "b"] },
          ]),
        }),
        "schema",
      ),
    ).toBe(true));
});

describe("watch: where it is allowed", () => {
  it("accepts valid book, briefing and Life lesson watches", () => {
    expect(run(book())).toEqual([]);
    expect(run(briefing())).toEqual([]);
    expect(run(lesson())).toEqual([]);
  });
  it("is forbidden on standalone packs", () => {
    const sa = {
      ...book({ id: "character", type: "standalone" }),
      author: undefined,
      year: undefined,
      cards: [card("character", 1)],
    };
    expect(has(sa, "only allowed on books, briefings and Life lessons")).toBe(true);
  });
  it("is forbidden on build packs", () => {
    const raw = lesson({ id: "build-2026-w40", type: "build" });
    expect(has(raw, "only allowed on books, briefings and Life lessons")).toBe(true);
  });
  it("is forbidden on series that are not Life lessons", () => {
    const raw = book({ id: "series-x", type: "series" });
    (raw.cards as AnyObj[]).forEach((c, i) => (c.id = `series-x-${i}`));
    expect(has(raw, "only allowed on books")).toBe(true);
  });
});

describe("watch: required from WATCH_REQUIRED_FROM", () => {
  it("older packs may skip it", () =>
    expect(run(book({ watch: undefined, createdAt: "2026-11-13" }))).toEqual([]));
  it("books created on or after the date need one", () =>
    expect(has(book({ watch: undefined, createdAt: WATCH_REQUIRED_FROM }), "is required")).toBe(
      true,
    ));
  it("briefings and Life lessons too", () => {
    expect(has(briefing({ watch: undefined, createdAt: "2027-01-04" }), "is required")).toBe(true);
    expect(has(lesson({ watch: undefined, createdAt: "2027-01-04" }), "is required")).toBe(true);
  });
  it("standalone packs never need one", () => {
    const sa = {
      ...book({ id: "character", type: "standalone", watch: undefined, createdAt: "2027-01-04" }),
      author: undefined,
      year: undefined,
      cards: [card("character", 1)],
    };
    expect(run(sa)).toEqual([]);
  });
});

describe("watch: shape", () => {
  it("book: 15–30 scenes", () =>
    expect(has(book({ watch: watch(scenes(10, 20)) }), "needs 15–30 scenes")).toBe(true));
  it("book: 180–420 s", () =>
    expect(has(book({ watch: watch(scenes(16, 5)) }), "runs 180–420 s")).toBe(true));
  it("briefing: 8–20 scenes and 90–240 s", () => {
    expect(has(briefing({ watch: watch(scenes(5, 20)) }), "needs 8–20 scenes")).toBe(true);
    expect(has(briefing({ watch: watch(scenes(17, 15)) }), "runs 90–240 s")).toBe(true);
  });
  it("Life lesson: 6–14 scenes and 60–200 s", () => {
    expect(has(lesson({ watch: watch(scenes(14, 5)) }), "needs 6–14 scenes")).toBe(true);
    expect(has(lesson({ watch: watch(scenes(5, 4)) }), "runs 60–200 s")).toBe(true);
  });
  it("starts with title and ends with recap", () => {
    const sc = scenes(16, 15);
    expect(
      has(book({ watch: watch(sc.slice(1).concat(sc[0])) }), 'first scene must be type "title"'),
    ).toBe(true);
    expect(
      has(book({ watch: watch(sc.slice(1).concat(sc[0])) }), 'last scene must be type "recap"'),
    ).toBe(true);
  });
  it("scene ids are unique", () =>
    expect(
      has(
        withScene({ id: "s-0", type: "statement", duration: 5, text: "Again." }),
        "duplicate scene id",
      ),
    ).toBe(true));
});

describe("watch: grounding", () => {
  it("cardRef must be a card in the pack", () => {
    expect(
      run(withScene({ id: "x", type: "statement", duration: 5, text: "Ok.", cardRef: "demo-03" })),
    ).toEqual([]);
    expect(
      has(
        withScene({ id: "x", type: "statement", duration: 5, text: "Ok.", cardRef: "other-03" }),
        'cardRef "other-03" is not a card',
      ),
    ).toBe(true);
  });
  it("emphasis must be in the text", () =>
    expect(
      has(
        withScene({
          id: "x",
          type: "statement",
          duration: 5,
          text: "Calm is a skill.",
          emphasis: "habit",
        }),
        "emphasis",
      ),
    ).toBe(true));
  it("number values appear verbatim in the cards", () => {
    const num = (value: string) =>
      withScene({
        id: "n",
        type: "number",
        duration: 6,
        value,
        label: "of people",
        cardRef: "demo-02",
      });
    expect(run(num("23 per cent"))).toEqual([]);
    expect(has(num("24 per cent"), 'number "24 per cent" must appear verbatim')).toBe(true);
  });
  it("charts need a cardRef", () =>
    expect(
      has(
        withScene({
          id: "c",
          type: "chart",
          kind: "bar",
          duration: 8,
          title: "Chart",
          points: [
            { label: "A", value: 1 },
            { label: "B", value: 2 },
          ],
          sourceNote: "Source",
        }),
        "chart scenes need a cardRef",
      ),
    ).toBe(true));
});

describe("watch: quotes", () => {
  const q = (text: string) => ({
    id: "q",
    type: "quote",
    duration: 8,
    text,
    attribution: "A. Author",
  });
  it("a modern book may reuse its one quote card", () =>
    expect(run(withScene(q("Short modern quote of a few words.")))).toEqual([]));
  it("but never a new quote", () =>
    expect(has(withScene(q("A different short line.")), "pack's own quote card text")).toBe(true));
  it("and never over 15 words", () =>
    expect(
      has(
        withScene(
          q(
            "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen",
          ),
        ),
        "≤ 15 words",
      ),
    ).toBe(true));
  it("public-domain packs may quote text already in a quote card", () => {
    const pd = (text: string) =>
      book({ publicDomain: true, watch: bookWatch([q(text)]) }, (c) => {
        c[4] = card("demo", 5, {
          format: "quote",
          quote: {
            text: "A long public domain sentence, with a clause after the comma.",
            attribution: "X",
          },
        });
      });
    expect(run(pd("A long public domain sentence"))).toEqual([]);
    expect(has(pd("A quote not in the cards"), "already in the pack's cards")).toBe(true);
  });
  it("Life lessons may not have quote scenes", () => {
    const raw = lesson({ watch: watch(scenes(5, 12, [q("Anything at all.")])) });
    expect(has(raw, "Life lessons may not have quote scenes")).toBe(true);
  });
});
