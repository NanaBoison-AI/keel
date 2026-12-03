import { describe, expect, it } from "vitest";
import { validateEarnModels, validatePacks } from "../scripts/validate-lib";
import { addDays, isoWeekId } from "../src/lib/dates";

type AnyObj = Record<string, unknown>;
const MODELS = new Set(["ai-automation-smes", "upwork-ai-integration"]);
const TOPICS = new Set(["llm-apis-in-practice"]);
const W1 = "2026-12-07"; // Monday of 2026-w50
const FORMATS = ["idea", "idea", "howto", "idea", "fact", "project", "recap"];
const task = {
  minutes: 120,
  steps: ["List 10 local businesses", "Note one task each repeats weekly"],
};
const economics = {
  startupCost: "Near zero beyond a laptop and an AI subscription.",
  timeToFirstSale: "Often several weeks; it may not happen in the first month.",
  paymentRoute: "Paystack for local clients (settled in cedis); verify each month.",
  commonFailure: "Building before anyone has agreed to pay.",
  suits: "Developers comfortable talking to business owners.",
  notFor: "Anyone wanting passive income.",
};
const decision = {
  goIf: ["At least one paying client", "Delivery took under 10 hours"],
  stopIf: ["No one agreed to a paid pilot", "You dreaded every hour"],
};
const project = {
  goal: "Talk to five potential buyers.",
  stack: ["Phone", "Google Sheets"],
  steps: ["Write the questions", "Book five calls", "Record what they pay for now"],
  doneWhen: ["Five conversations logged"],
};

function earnPack(
  stage = 1,
  weekOf = W1,
  over: AnyObj = {},
  cardOver?: (c: AnyObj[]) => AnyObj[],
): AnyObj {
  const id = (over.id as string) ?? `earn-${isoWeekId(weekOf)}`;
  let cards: AnyObj[] = Array.from({ length: 7 }, (_, i) => ({
    id: `${id}-0${i + 1}`,
    pillar: "mentor",
    format: FORMATS[i],
    hook: `Earn ${id} stage ${stage} day ${i + 1} hook`,
    body: "A body that is comfortably longer than twenty characters.",
    mixable: false,
    version: 1,
    releaseOn: addDays(weekOf, i),
    ...(i <= 4 ? { task } : {}),
    ...(i === 0 ? { source: { url: "https://paystack.com/gh" } } : {}),
    ...(i === 0 && stage === 1 ? { economics } : {}),
    ...(i === 5 ? { project } : {}),
    ...(i === 6 && stage === 4 ? { decision } : {}),
  }));
  if (cardOver) cards = cardOver(cards);
  return {
    schemaVersion: 1,
    id,
    type: "build",
    track: "earn",
    title: "AI automation for small businesses",
    pillar: "mentor",
    origin: "ai",
    publicDomain: false,
    summary: "s",
    estMinutes: 6,
    version: 1,
    createdAt: weekOf,
    updatedAt: weekOf,
    weekOf,
    modelId: "ai-automation-smes",
    stage,
    sources: [{ title: "Paystack Ghana", url: "https://paystack.com/gh" }],
    cards,
    ...over,
  };
}
const fileFor = (r: AnyObj) => ({ file: `builds/${r.id}.json`, folder: "builds", raw: r });
const rules = (raws: AnyObj | AnyObj[], ctx: AnyObj = { modelIds: MODELS, topicIds: TOPICS }) =>
  validatePacks((Array.isArray(raws) ? raws : [raws]).map(fileFor), ctx).problems.map(
    (p) => p.rule,
  );
const has = (raws: AnyObj | AnyObj[], fragment: string, ctx?: AnyObj) =>
  expect(rules(raws, ctx).some((r) => r.includes(fragment))).toBe(true);
const swap =
  (i: number, over: AnyObj, drop: string[] = []) =>
  (c: AnyObj[]) => {
    const next = { ...c[i], ...over };
    for (const k of drop) delete next[k];
    c[i] = next;
    return c;
  };
const month = (model = "ai-automation-smes") =>
  [1, 2, 3, 4].map((stage) => earnPack(stage, addDays(W1, (stage - 1) * 7), { modelId: model }));

describe("earn weeks (Earn track)", () => {
  it("accepts a valid stage 1 week, and a full 4-week model", () => {
    expect(rules(earnPack(1))).toEqual([]);
    expect(rules(month())).toEqual([]);
  });

  it("id is earn-YYYY-wNN", () =>
    has(earnPack(1, W1, { id: "earn-week-50" }), "id must be earn-YYYY-wNN"));

  it("shares the Builder shape: 7 cards, daily release, unmixable, Sat project, Sun recap, ai/mentor, no quotes", () => {
    has(
      earnPack(1, W1, {}, (c) => c.slice(0, 6)),
      "exactly 7 cards",
    );
    has(earnPack(1, W1, {}, swap(2, { releaseOn: W1 })), "Wed card must have releaseOn 2026-12-09");
    has(earnPack(1, W1, {}, swap(3, { mixable: true })), "Thu card must have mixable: false");
    has(earnPack(1, W1, {}, swap(5, {}, ["project"])), "Saturday card must have a project");
    has(earnPack(1, W1, {}, swap(6, { format: "idea" })), 'Sunday card must be format "recap"');
    has(earnPack(1, W1, { origin: "source" }), 'earn pack must have origin "ai"');
    has(
      earnPack(1, W1, {}, swap(1, { quote: { text: "x y", attribution: "z" } })),
      "may not contain quotes",
    );
  });

  it("modelId must exist in earn-models.json; stage is required; no topicId", () => {
    has(earnPack(1, W1, { modelId: "nope" }), 'modelId "nope" is not in earn-models.json');
    has(earnPack(1, W1, { modelId: undefined }), "requires modelId");
    has(earnPack(1, W1), "needs content/earn-models.json", { topicIds: TOPICS });
    has(earnPack(1, W1, { stage: undefined }), "requires stage (1–4)");
    has(earnPack(1, W1, { topicId: "llm-apis-in-practice" }), "must not have a topicId");
    expect(rules(earnPack(1, W1, { stage: 5 })).some((r) => r.startsWith("schema: stage"))).toBe(
      true,
    );
  });

  it("Mon–Fri each carry a task; Sat/Sun may not", () => {
    has(earnPack(1, W1, {}, swap(3, {}, ["task"])), "Thu card requires a task");
    has(earnPack(1, W1, {}, swap(6, { task })), "only Mon–Fri cards may have a task");
    expect(
      rules(earnPack(1, W1, {}, swap(2, { task: { minutes: 200, steps: ["a", "b"] } }))).some((r) =>
        r.startsWith("schema:"),
      ),
    ).toBe(true);
  });

  it("Monday cites a source and the pack lists sources; other days needn't", () => {
    has(earnPack(1, W1, {}, swap(0, {}, ["source"])), "Mon card requires source.url");
    has(earnPack(1, W1, { sources: [] }), "requires non-empty sources");
    expect(rules(earnPack(1))).toEqual([]); // Tue–Fri have no source.url in the fixture
  });

  it("economics: required on stage 1 Monday, nowhere else", () => {
    has(earnPack(1, W1, {}, swap(0, {}, ["economics"])), "stage 1 Mon card requires economics");
    has(
      earnPack(1, W1, {}, swap(1, { economics })),
      "economics is only allowed on the stage 1 Mon card",
    );
    has(
      month().map((p, i) =>
        i === 1 ? earnPack(2, addDays(W1, 7), {}, swap(0, { economics })) : p,
      ),
      "economics is only allowed on the stage 1 Mon card",
    );
  });

  it("decision: required on stage 4 Sunday, nowhere else", () => {
    const m = month();
    m[3] = earnPack(4, addDays(W1, 21), {}, swap(6, {}, ["decision"]));
    has(m, "stage 4 Sun card requires a decision");
    has(
      earnPack(1, W1, {}, swap(6, { decision })),
      "decision is only allowed on the stage 4 Sun card",
    );
  });

  it("stages of one model run in consecutive weeks", () => {
    has(
      earnPack(2, addDays(W1, 7)),
      'stage 2 of "ai-automation-smes" needs stage 1 of the same model in the previous week (2026-12-07)',
    );
    has([earnPack(1, W1), earnPack(2, addDays(W1, 14))], "needs stage 1 of the same model");
    has(
      [earnPack(1, W1, { modelId: "upwork-ai-integration" }), earnPack(2, addDays(W1, 7))],
      "needs stage 1 of the same model",
    );
    has([earnPack(1, W1), earnPack(3, addDays(W1, 7))], "needs stage 2");
  });

  it("at most one pack per (track, weekOf); a Builder and an Earn week can share a week", () => {
    const dup = earnPack(1, W1, {}, (c) => c.map((x) => ({ ...x, hook: `${x.hook} (copy)` })));
    has([earnPack(1), dup], "duplicate earn week for weekOf 2026-12-07");
    const builder = {
      ...earnPack(1, W1),
      id: "build-2026-w50",
      track: "builder",
      modelId: undefined,
      stage: undefined,
      topicId: "llm-apis-in-practice",
      cards: (earnPack(1).cards as AnyObj[]).map((c, i) => {
        const rest = { ...c };
        delete rest.task;
        delete rest.economics;
        return {
          ...rest,
          id: `build-2026-w50-0${i + 1}`,
          hook: `Builder day ${i + 1} hook`,
          source: i <= 4 ? { url: "https://docs.example.com" } : undefined,
        };
      }),
    };
    expect(rules([earnPack(1), builder])).toEqual([]);
  });

  it("code stays in Builder weeks; task/economics/decision stay in Earn weeks", () => {
    has(
      earnPack(1, W1, {}, swap(2, { code: { language: "sql", snippet: "select 1" } })),
      "code is only allowed in Builder weeks",
    );
    const builder: AnyObj = {
      ...earnPack(1, W1),
      id: "build-2026-w50",
      track: undefined,
      modelId: undefined,
      stage: undefined,
      topicId: "llm-apis-in-practice",
    };
    builder.cards = (builder.cards as AnyObj[]).map((c, i) => ({
      ...c,
      id: `build-2026-w50-0${i + 1}`,
      source: i <= 4 ? { url: "https://docs.example.com" } : undefined,
    }));
    has(builder, "task, economics and decision are only for earn weeks");
    has({ ...builder, modelId: "ai-automation-smes" }, "modelId and stage are only for earn weeks");
  });
});

describe("earn fields outside build packs", () => {
  const lesson = (cardOver: AnyObj, packOver: AnyObj = {}): AnyObj => ({
    schemaVersion: 1,
    id: "lesson",
    type: "series",
    origin: "ai",
    title: "L",
    pillar: "mentor",
    publicDomain: false,
    summary: "s",
    estMinutes: 5,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    ...packOver,
    cards: [
      {
        id: "lesson-01",
        pillar: "mentor",
        format: "hook",
        hook: "Lesson hook one here",
        body: "A body that is long enough.",
        mixable: false,
        version: 1,
      },
      ...[2, 3, 4].map((n) => ({
        id: `lesson-0${n}`,
        pillar: "mentor",
        format: "idea",
        hook: `Lesson hook ${n} here`,
        body: "A body that is long enough.",
        mixable: true,
        version: 1,
      })),
      {
        id: "lesson-05",
        pillar: "mentor",
        format: "challenge",
        hook: "Lesson hook five here",
        body: "A body that is long enough.",
        mixable: true,
        version: 1,
        ...cardOver,
      },
      {
        id: "lesson-06",
        pillar: "mentor",
        format: "recap",
        hook: "Lesson hook six here",
        body: "A body that is long enough.",
        mixable: false,
        version: 1,
      },
    ],
  });
  const r = (cardOver: AnyObj, packOver?: AnyObj) =>
    validatePacks(
      [{ file: "series/lesson.json", folder: "series", raw: lesson(cardOver, packOver) }],
      { modelIds: MODELS },
    ).problems.map((p) => p.rule);
  it("rejects task, economics, decision, track, modelId and stage on other packs", () => {
    expect(r({ task })).toContain("task is only allowed in earn weeks");
    expect(r({ economics })).toContain("economics is only allowed in earn weeks");
    expect(r({ decision })).toContain("decision is only allowed in earn weeks");
    expect(r({}, { track: "earn" })).toContain(
      "track, modelId and stage are only allowed in build packs",
    );
  });
});

describe("validateEarnModels", () => {
  const model = { id: "ai-automation-smes", title: "AI automation", brief: "b", status: "queued" };
  const packs = (stages: number[]) =>
    stages.map((stage) => ({ type: "build", track: "earn", modelId: model.id, stage }) as never);
  it("accepts queued and partial in_progress models", () => {
    expect(validateEarnModels([model], [])).toEqual([]);
    expect(validateEarnModels([{ ...model, status: "in_progress" }], packs([1, 2]))).toEqual([]);
  });
  it("a done model needs all 4 stages", () => {
    expect(validateEarnModels([{ ...model, status: "done" }], packs([1, 2, 3]))[0].rule).toContain(
      "missing stage(s) 4",
    );
    expect(validateEarnModels([{ ...model, status: "done" }], packs([1, 2, 3, 4]))).toEqual([]);
  });
  it("schema errors and duplicate ids", () => {
    expect(validateEarnModels([{ ...model, brief: "x".repeat(401) }], [])).not.toHaveLength(0);
    expect(validateEarnModels([{ ...model, timely: "yes" }], [])).not.toHaveLength(0);
    expect(validateEarnModels([model, model], [])).toHaveLength(1);
  });
});
