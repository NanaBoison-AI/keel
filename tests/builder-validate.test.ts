import { describe, it, expect } from "vitest";
import { validatePacks, validateBuilderTopics } from "../scripts/validate-lib";

type AnyObj = Record<string, unknown>;
const TOPICS = new Set(["llm-apis-in-practice", "evals"]);
const WEEK = "2026-w50";
const MONDAY = "2026-12-07";
const day = (i: number) => `2026-12-${String(7 + i).padStart(2, "0")}`;
const FORMATS = ["idea", "idea", "howto", "idea", "fact", "project", "recap"];

const project = {
  goal: "Build a tiny service that calls a model API and logs token usage.",
  stack: ["Python", "AWS Lambda"],
  steps: ["Create the function", "Call the API", "Log usage"],
  doneWhen: ["A request returns a completion"],
  teardown: "Delete the Lambda function.",
};

function buildCard(id: string, i: number, over: AnyObj = {}): AnyObj {
  return {
    id: `${id}-0${i + 1}`,
    pillar: "mentor",
    format: FORMATS[i],
    hook: `Builder hook ${id} day ${i + 1} here`,
    body: "A body that is comfortably longer than twenty characters.",
    mixable: false,
    version: 1,
    releaseOn: day(i),
    ...(i <= 4 ? { source: { url: `https://docs.example.com/page-${i}` } } : {}),
    ...(i === 5 ? { project } : {}),
    ...(i === 2 ? { code: { language: "python", snippet: "print('hi')" } } : {}),
    ...over,
  };
}

function build(over: AnyObj = {}, cardOver?: (c: AnyObj[]) => AnyObj[]): AnyObj {
  const id = (over.id as string) ?? `build-${WEEK}`;
  let cards = Array.from({ length: 7 }, (_, i) => buildCard(id, i));
  if (cardOver) cards = cardOver(cards);
  return {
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
    createdAt: "2026-12-05",
    updatedAt: "2026-12-05",
    weekOf: MONDAY,
    topicId: "llm-apis-in-practice",
    sources: [{ title: "Docs", url: "https://docs.example.com" }],
    cards,
    ...over,
  };
}

const rules = (raw: AnyObj | AnyObj[], topicIds: Set<string> | undefined = TOPICS) => {
  const list = Array.isArray(raw) ? raw : [raw];
  return validatePacks(
    list.map((r, n) => ({
      file: `builds/${(r.id as string) ?? "x" + n}.json`,
      folder: "builds",
      raw: r,
    })),
    { topicIds },
  ).problems.map((p) => p.rule);
};
const expectRule = (raw: AnyObj | AnyObj[], fragment: string, topicIds?: Set<string>) =>
  expect(rules(raw, topicIds ?? TOPICS).some((r) => r.includes(fragment))).toBe(true);
const swap =
  (i: number, over: AnyObj, drop: string[] = []) =>
  (c: AnyObj[]) => {
    const next = { ...c[i], ...over };
    for (const k of drop) delete (next as AnyObj)[k];
    c[i] = next;
    return c;
  };

describe("build packs (Builder track)", () => {
  it("accepts a valid Builder week", () => expect(rules(build())).toEqual([]));

  it("must be origin ai and pillar mentor, with mentor cards", () => {
    expectRule(build({ origin: "source" }), 'origin "ai"');
    expectRule(build({ pillar: "work" }), 'pillar "mentor"');
    expectRule(build({}, swap(1, { pillar: "work" })), 'cards must have pillar "mentor"');
  });
  it("id is build-YYYY-wNN and weekOf is the Monday of that ISO week", () => {
    expectRule(build({ id: "build-week-50" }), "id must be build-YYYY-wNN");
    expectRule(build({ weekOf: "2026-12-08" }), "must be a Monday");
    expectRule(
      build({ weekOf: "2026-12-14" }, (c) =>
        c.map((x, i) => ({ ...x, releaseOn: `2026-12-${14 + i}` })),
      ),
      "is in ISO week 2026-w51, not 2026-w50",
    );
    expectRule(build({ weekOf: undefined }), "requires weekOf");
  });
  it("topicId must exist in builder-topics.json", () => {
    expectRule(build({ topicId: "nope" }), 'topicId "nope" is not in builder-topics.json');
    expectRule(build({ topicId: undefined }), "requires topicId");
    const noTopics = validatePacks(
      [{ file: `builds/build-${WEEK}.json`, folder: "builds", raw: build() }],
      {},
    );
    expect(
      noTopics.problems.some((p) => p.rule.includes("needs content/builder-topics.json")),
    ).toBe(true);
  });
  it("has exactly 7 cards", () => {
    expectRule(
      build({}, (c) => c.slice(0, 6)),
      "exactly 7 cards",
    );
  });
  it("card i is released on weekOf + i days", () => {
    expectRule(
      build({}, swap(3, { releaseOn: day(4) })),
      "Thu card must have releaseOn 2026-12-10",
    );
    expectRule(
      build({}, swap(0, {}, ["releaseOn"])),
      "Mon card must have releaseOn 2026-12-07 (has none)",
    );
  });
  it("all cards are mixable: false", () => {
    expectRule(build({}, swap(2, { mixable: true })), "Wed card must have mixable: false");
  });
  it("Saturday is the project card, and only Saturday", () => {
    expectRule(build({}, swap(5, { format: "idea" })), 'Saturday card must be format "project"');
    expectRule(build({}, swap(5, {}, ["project"])), "Saturday card must have a project");
    expectRule(
      build({}, swap(1, { format: "project" })),
      'only the Saturday card may be format "project"',
    );
    expectRule(build({}, swap(1, { project })), "only the Saturday card may have a project");
  });
  it("Sunday is the recap", () => {
    expectRule(build({}, swap(6, { format: "idea" })), 'Sunday card must be format "recap"');
  });
  it("Mon–Fri cards cite source.url and the pack lists sources", () => {
    expectRule(build({}, swap(4, {}, ["source"])), "Fri card requires source.url");
    expectRule(build({ sources: [] }), "requires non-empty sources");
  });
  it("has no quotes", () => {
    expectRule(
      build({}, swap(0, { quote: { text: "short", attribution: "x" } })),
      "may not contain quotes",
    );
  });
  it("at most one build pack per weekOf", () => {
    const a = build();
    const b = build({ id: "build-2026-w50" }, (c) =>
      c.map((x) => ({
        ...x,
        id: String(x.id).replace("build-", "dup-build-").replace(/^dup-/, "build-"),
        hook: `${x.hook} again`,
      })),
    );
    // same id would also clash on file names; use the same weekOf under the same id twice
    expectRule([a, { ...b }], "duplicate builder week for weekOf 2026-12-07");
  });
  it("Builder cards may cite sources (Life lessons still may not)", () => {
    expect(rules(build()).some((r) => r.includes("may not contain source references"))).toBe(false);
  });
});

describe("Builder-only fields stay out of other packs", () => {
  const lesson = (cardOver: AnyObj): AnyObj => ({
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
    cards: [
      {
        id: "lesson-01",
        pillar: "mentor",
        format: "hook",
        hook: "Lesson hook number one",
        body: "A body that is long enough here.",
        mixable: false,
        version: 1,
      },
      ...[2, 3, 4].map((n) => ({
        id: `lesson-0${n}`,
        pillar: "mentor",
        format: "idea",
        hook: `Lesson hook number ${n}`,
        body: "A body that is long enough here.",
        mixable: true,
        version: 1,
      })),
      {
        id: "lesson-05",
        pillar: "mentor",
        format: "challenge",
        hook: "Lesson hook number five",
        body: "A body that is long enough here.",
        mixable: true,
        version: 1,
        ...cardOver,
      },
      {
        id: "lesson-06",
        pillar: "mentor",
        format: "recap",
        hook: "Lesson hook number six",
        body: "A body that is long enough here.",
        mixable: false,
        version: 1,
      },
    ],
  });
  const r = (cardOver: AnyObj) =>
    validatePacks([{ file: "series/lesson.json", folder: "series", raw: lesson(cardOver) }], {
      topicIds: TOPICS,
    }).problems.map((p) => p.rule);
  it("rejects releaseOn, code, project and the project format outside build packs", () => {
    expect(r({ releaseOn: "2026-12-07" })).toContain("releaseOn is only allowed in build packs");
    expect(r({ code: { language: "sql", snippet: "select 1" } })).toContain(
      "code is only allowed in build packs",
    );
    expect(r({ project })).toContain("project is only allowed in build packs");
    expect(r({ format: "project" })).toContain('format "project" is only allowed in build packs');
  });
  it("Life lessons still may not cite sources", () => {
    expect(r({ source: { url: "https://example.com" } })).toContain(
      '"ai" packs may not contain source references',
    );
  });
});

describe("validateBuilderTopics", () => {
  const topic = { id: "evals", title: "Evals", group: "ai-systems", brief: "b", status: "queued" };
  const pack = (topicId: string) => ({ type: "build", topicId }) as never;
  it("accepts queued topics", () => expect(validateBuilderTopics([topic], [])).toEqual([]));
  it("timely defaults to false and must be boolean", () => {
    expect(validateBuilderTopics([{ ...topic, timely: "yes" }], [])).not.toHaveLength(0);
  });
  it("rejects a bad group, a long brief and duplicate ids", () => {
    expect(validateBuilderTopics([{ ...topic, group: "nope" }], [])).not.toHaveLength(0);
    expect(validateBuilderTopics([{ ...topic, brief: "x".repeat(301) }], [])).not.toHaveLength(0);
    expect(validateBuilderTopics([topic, topic], [])).toHaveLength(1);
  });
  it("a done topic needs a build pack with that topicId", () => {
    expect(validateBuilderTopics([{ ...topic, status: "done" }], [])).toHaveLength(1);
    expect(validateBuilderTopics([{ ...topic, status: "done" }], [pack("other")])).toHaveLength(1);
    expect(validateBuilderTopics([{ ...topic, status: "done" }], [pack("evals")])).toEqual([]);
  });
});
