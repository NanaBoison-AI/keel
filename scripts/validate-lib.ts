import {
  BuilderTopics,
  Curriculum,
  EarnModels,
  Pack,
  Queue,
  PACK_FOLDERS,
  WATCH_REQUIRED_FROM,
  watchSeconds,
  type PackType,
} from "../schema/content";
import { addDays, isoWeekId, mondayOf } from "../src/lib/dates";

export interface LoadedPack {
  file: string; // e.g. books/meditations.json
  folder: string;
  raw: unknown;
}

export interface Problem {
  file: string;
  cardId?: string;
  rule: string;
}

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export interface ValidateContext {
  /** Ids in builder-topics.json; undefined when the file is missing. */
  topicIds?: Set<string>;
  /** Ids in earn-models.json; undefined when the file is missing. */
  modelIds?: Set<string>;
}

const trackOf = (p: Pack) => p.track ?? "builder";

/** Pure validation: takes loaded JSON, returns problems. */
export function validatePacks(
  files: LoadedPack[],
  ctx: ValidateContext = {},
): { problems: Problem[]; packs: Pack[] } {
  const problems: Problem[] = [];
  const packs: { file: string; pack: Pack }[] = [];

  for (const f of files) {
    const parsed = Pack.safeParse(f.raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        problems.push({ file: f.file, rule: `schema: ${issue.path.join(".")} — ${issue.message}` });
      }
      continue;
    }
    packs.push({ file: f.file, pack: parsed.data });
  }

  const cardIds = new Map<string, string>();
  const hooks = new Map<string, string>();
  const buildWeeks = new Map<string, string>();

  for (const { file, pack } of packs) {
    const base = file
      .split("/")
      .pop()!
      .replace(/\.json$/, "");
    if (base !== pack.id)
      problems.push({ file, rule: `filename "${base}" must equal pack id "${pack.id}"` });
    const folder = file.split("/")[0];
    if (folder !== PACK_FOLDERS[pack.type as PackType]) {
      problems.push({
        file,
        rule: `type "${pack.type}" must live in content/${PACK_FOLDERS[pack.type as PackType]}/`,
      });
    }

    let quoteCount = 0;
    pack.cards.forEach((card, i) => {
      const p = (rule: string) => problems.push({ file, cardId: card.id, rule });
      if (cardIds.has(card.id)) p(`duplicate card id (also in ${cardIds.get(card.id)})`);
      cardIds.set(card.id, file);
      if (!card.id.startsWith(`${pack.id}-`)) p(`card id must start with "${pack.id}-"`);
      const key = card.hook.trim().toLowerCase();
      if (hooks.has(key)) p(`duplicate hook text (also in ${hooks.get(key)})`);
      hooks.set(key, file);

      if (card.quote) {
        quoteCount++;
        if (!pack.publicDomain && wordCount(card.quote.text) > 15) {
          p(
            `quote in non-public-domain pack must be ≤ 15 words (is ${wordCount(card.quote.text)})`,
          );
        }
      }
      if (pack.origin === "ai") {
        if (card.pillar !== "mentor") p('every card in an "ai" pack must have pillar "mentor"');
        if (card.quote) p('"ai" packs may not contain quotes');
        // Life lessons stay source-free; Builder weeks are researched and must cite sources.
        if (card.source && pack.type !== "build") p('"ai" packs may not contain source references');
      } else if (card.pillar === "mentor") {
        p('only "ai" packs may contain cards with pillar "mentor"');
      }
      if (pack.type !== "build") {
        if (card.releaseOn) p("releaseOn is only allowed in build packs");
        if (card.code) p("code is only allowed in build packs");
        if (card.project) p("project is only allowed in build packs");
        if (card.format === "project") p('format "project" is only allowed in build packs');
        if (card.task) p("task is only allowed in earn weeks");
        if (card.economics) p("economics is only allowed in earn weeks");
        if (card.decision) p("decision is only allowed in earn weeks");
      }
      if (pack.type === "standalone" && card.pillar !== pack.pillar) {
        p(`card pillar "${card.pillar}" must match standalone pack pillar "${pack.pillar}"`);
      }
      if (pack.type === "briefing" && !card.source?.url) p("briefing card requires source.url");
      if (pack.type === "book") {
        if (i === 0 && card.format !== "hook") p('first card of a book must be format "hook"');
        if (i === pack.cards.length - 1 && card.format !== "recap")
          p('last card of a book must be format "recap"');
        if ((card.format === "hook" || card.format === "recap") && card.mixable) {
          p(`${card.format} card must have mixable: false`);
        }
      }
    });

    if (!pack.publicDomain && quoteCount > 1) {
      problems.push({
        file,
        rule: `non-public-domain pack may contain at most one quote (has ${quoteCount})`,
      });
    }
    if ((pack.pillar === "mentor") !== (pack.origin === "ai")) {
      problems.push({
        file,
        rule: `pillar "mentor" and origin "ai" go together (pillar "${pack.pillar}", origin "${pack.origin}")`,
      });
    }
    if (pack.origin === "ai" && pack.type !== "build") {
      const bad = (rule: string) => problems.push({ file, rule: `"ai" pack ${rule}` });
      if (pack.type !== "series") bad('must have type "series"');
      if (pack.author) bad("must not have an author");
      if (pack.year !== undefined) bad("must not have a year");
      if (pack.publicDomain) bad("must not be publicDomain");
      if (pack.cards.length < 6 || pack.cards.length > 10) {
        bad(`must have 6–10 cards (has ${pack.cards.length})`);
      }
      const first = pack.cards[0];
      const last = pack.cards[pack.cards.length - 1];
      if (first.format !== "hook") bad('first card must be format "hook"');
      if (last.format !== "recap") bad('last card must be format "recap"');
      for (const c of [first, last]) {
        if ((c.format === "hook" || c.format === "recap") && c.mixable) {
          problems.push({ file, cardId: c.id, rule: `${c.format} card must have mixable: false` });
        }
      }
      if (!pack.cards.some((c) => c.format === "challenge" || c.format === "reflection")) {
        bad('needs at least one "challenge" or "reflection" card');
      }
    }
    if (pack.type === "book") {
      if (!pack.author) problems.push({ file, rule: "book requires author" });
      if (pack.year === undefined) problems.push({ file, rule: "book requires year" });
      if (pack.cards.length < 10 || pack.cards.length > 20) {
        problems.push({ file, rule: `book must have 10–20 cards (has ${pack.cards.length})` });
      }
    }
    if (pack.type === "build") validateBuild(file, pack, ctx, buildWeeks, problems);
    else if (pack.track || pack.modelId || pack.stage) {
      problems.push({ file, rule: "track, modelId and stage are only allowed in build packs" });
    }
    validateWatch(file, pack, problems);
    if (pack.type === "briefing") {
      if (!pack.expiresAt) problems.push({ file, rule: "briefing requires expiresAt" });
      if (!pack.sources?.length)
        problems.push({ file, rule: "briefing requires non-empty sources" });
      if (!/^\d{4}-w\d{2}$/.test(pack.id))
        problems.push({ file, rule: "briefing id must be YYYY-wNN" });
    }
  }

  validateEarnSequence(packs, problems);
  return { problems, packs: packs.map((p) => p.pack) };
}

type WatchKind = "book" | "briefing" | "lesson";
/** Which packs may carry a Watch: books, briefings and Life lessons (ai series). */
export function watchKind(pack: Pack): WatchKind | null {
  if (pack.type === "book") return "book";
  if (pack.type === "briefing") return "briefing";
  if (pack.type === "series" && pack.origin === "ai") return "lesson";
  return null;
}
const WATCH_SHAPE: Record<WatchKind, { scenes: [number, number]; seconds: [number, number] }> = {
  book: { scenes: [15, 30], seconds: [180, 420] },
  briefing: { scenes: [8, 20], seconds: [90, 240] },
  lesson: { scenes: [6, 14], seconds: [60, 200] },
};
const KIND_LABEL: Record<WatchKind, string> = {
  book: "book",
  briefing: "briefing",
  lesson: "Life lesson",
};

/** Watch scripts (§9e): where they are allowed or required, their shape, and grounding in the cards. */
function validateWatch(file: string, pack: Pack, problems: Problem[]) {
  const kind = watchKind(pack);
  const w = pack.watch;
  const bad = (rule: string, sceneId?: string) =>
    problems.push({ file, rule: `watch${sceneId ? ` scene "${sceneId}"` : ""}: ${rule}` });
  if (!kind) {
    if (w)
      bad(
        `is only allowed on books, briefings and Life lessons (not ${pack.type === "series" ? "source series" : pack.type} packs)`,
      );
    return;
  }
  if (!w) {
    if (pack.createdAt.slice(0, 10) >= WATCH_REQUIRED_FROM) {
      bad(`is required on ${KIND_LABEL[kind]} packs created on or after ${WATCH_REQUIRED_FROM}`);
    }
    return;
  }
  const shape = WATCH_SHAPE[kind];
  const n = w.scenes.length;
  if (n < shape.scenes[0] || n > shape.scenes[1]) {
    bad(`a ${KIND_LABEL[kind]} needs ${shape.scenes[0]}–${shape.scenes[1]} scenes (has ${n})`);
  }
  const total = watchSeconds(w);
  if (total < shape.seconds[0] || total > shape.seconds[1]) {
    bad(
      `a ${KIND_LABEL[kind]} runs ${shape.seconds[0]}–${shape.seconds[1]} s in total (is ${total} s)`,
    );
  }
  if (w.scenes[0]?.type !== "title") bad('first scene must be type "title"');
  if (w.scenes[n - 1]?.type !== "recap") bad('last scene must be type "recap"');

  const cardIds = new Set(pack.cards.map((c) => c.id));
  const cardText = pack.cards
    .map((c) => [c.hook, c.body, c.deeper ?? "", c.quote?.text ?? ""].join("\n"))
    .join("\n");
  const cardQuotes = pack.cards.flatMap((c) => (c.quote ? [c.quote.text] : []));
  const ids = new Set<string>();
  for (const sc of w.scenes) {
    if (ids.has(sc.id)) bad("duplicate scene id", sc.id);
    ids.add(sc.id);
    if (sc.cardRef !== undefined && !cardIds.has(sc.cardRef)) {
      bad(`cardRef "${sc.cardRef}" is not a card in this pack`, sc.id);
    }
    if (sc.type === "statement" && sc.emphasis !== undefined && !sc.text.includes(sc.emphasis)) {
      bad(`emphasis "${sc.emphasis}" must appear in the scene's text`, sc.id);
    }
    if (sc.type === "number" && !cardText.includes(sc.value)) {
      bad(`number "${sc.value}" must appear verbatim in one of the pack's cards`, sc.id);
    }
    if (sc.type === "chart" && !sc.cardRef) bad("chart scenes need a cardRef", sc.id);
    if (sc.type === "quote") {
      if (kind === "lesson") bad("Life lessons may not have quote scenes", sc.id);
      else if (!pack.publicDomain) {
        if (wordCount(sc.text) > 15) {
          bad(
            `quote in a non-public-domain pack must be ≤ 15 words (is ${wordCount(sc.text)})`,
            sc.id,
          );
        }
        if (!cardQuotes.includes(sc.text)) {
          bad(
            "quote must be the pack's own quote card text, word for word (a Watch never adds quotes)",
            sc.id,
          );
        }
      } else if (!cardQuotes.some((q) => q.includes(sc.text))) {
        bad(
          "quote must come from a quote already in the pack's cards (a Watch never adds quotes)",
          sc.id,
        );
      }
    }
  }
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Weekly Mentor packs: Builder (§9c) and Earn (§9d) weeks share the shape; each track adds rules. */
function validateBuild(
  file: string,
  pack: Pack,
  ctx: ValidateContext,
  weeks: Map<string, string>,
  problems: Problem[],
) {
  const track = trackOf(pack);
  const earn = track === "earn";
  const bad = (rule: string, cardId?: string) =>
    problems.push({ file, cardId, rule: `${earn ? "earn" : "build"} pack ${rule}` });
  if (pack.origin !== "ai") bad('must have origin "ai"');
  if (pack.pillar !== "mentor") bad('must have pillar "mentor"');
  for (const c of pack.cards)
    if (c.pillar !== "mentor") bad('cards must have pillar "mentor"', c.id);

  const prefix = earn ? "earn" : "build";
  const idMatch = new RegExp(`^${prefix}-(\\d{4}-w\\d{2})$`).exec(pack.id);
  if (!idMatch) bad(`id must be ${prefix}-YYYY-wNN`);
  if (!pack.weekOf) bad("requires weekOf (the Monday of its ISO week)");
  else {
    if (mondayOf(pack.weekOf) !== pack.weekOf) bad(`weekOf ${pack.weekOf} must be a Monday`);
    if (idMatch && isoWeekId(pack.weekOf) !== idMatch[1]) {
      bad(`weekOf ${pack.weekOf} is in ISO week ${isoWeekId(pack.weekOf)}, not ${idMatch[1]}`);
    }
    const key = `${track}:${pack.weekOf}`;
    const other = weeks.get(key);
    if (other) bad(`duplicate ${track} week for weekOf ${pack.weekOf} (also ${other})`);
    weeks.set(key, file);
  }

  if (earn) {
    if (pack.topicId) bad("must not have a topicId (that is for Builder weeks)");
    if (!pack.modelId) bad("requires modelId");
    else if (!ctx.modelIds) bad("needs content/earn-models.json to check modelId");
    else if (!ctx.modelIds.has(pack.modelId))
      bad(`modelId "${pack.modelId}" is not in earn-models.json`);
    if (pack.stage === undefined) bad("requires stage (1–4)");
  } else {
    if (pack.modelId || pack.stage !== undefined) bad("modelId and stage are only for earn weeks");
    if (!pack.topicId) bad("requires topicId");
    else if (!ctx.topicIds) bad("needs content/builder-topics.json to check topicId");
    else if (!ctx.topicIds.has(pack.topicId))
      bad(`topicId "${pack.topicId}" is not in builder-topics.json`);
  }

  if (pack.cards.length !== 7)
    bad(`must have exactly 7 cards, Monday to Sunday (has ${pack.cards.length})`);
  pack.cards.forEach((c, i) => {
    const day = DAYS[i] ?? `card ${i + 1}`;
    if (pack.weekOf && c.releaseOn !== addDays(pack.weekOf, i)) {
      bad(
        `${day} card must have releaseOn ${addDays(pack.weekOf, i)} (has ${c.releaseOn ?? "none"})`,
        c.id,
      );
    }
    if (c.mixable) bad(`${day} card must have mixable: false`, c.id);
    if (c.quote) bad("may not contain quotes", c.id);
    if (i === 5) {
      if (c.format !== "project") bad('Saturday card must be format "project"', c.id);
      if (!c.project) bad("Saturday card must have a project", c.id);
    } else {
      if (c.format === "project") bad(`only the Saturday card may be format "project"`, c.id);
      if (c.project) bad("only the Saturday card may have a project", c.id);
    }
    if (i === 6 && c.format !== "recap") bad('Sunday card must be format "recap"', c.id);

    if (earn) {
      if (c.code) bad("code is only allowed in Builder weeks", c.id);
      if (i <= 4 && !c.task) bad(`${day} card requires a task`, c.id);
      if (i > 4 && c.task) bad(`only Mon–Fri cards may have a task`, c.id);
      if (i === 0 && !c.source?.url) bad("Mon card requires source.url", c.id);
      const economicsHere = pack.stage === 1 && i === 0;
      if (economicsHere && !c.economics) bad("stage 1 Mon card requires economics", c.id);
      if (!economicsHere && c.economics)
        bad("economics is only allowed on the stage 1 Mon card", c.id);
      const decisionHere = pack.stage === 4 && i === 6;
      if (decisionHere && !c.decision) bad("stage 4 Sun card requires a decision", c.id);
      if (!decisionHere && c.decision)
        bad("decision is only allowed on the stage 4 Sun card", c.id);
    } else {
      if (i <= 4 && !c.source?.url) bad(`${day} card requires source.url`, c.id);
      if (c.task || c.economics || c.decision)
        bad("task, economics and decision are only for earn weeks", c.id);
    }
  });
  if (!pack.sources?.length) bad("requires non-empty sources");
}

/** Earn: stage n > 1 of a model must follow stage n − 1 of the same model in the previous week. */
function validateEarnSequence(packs: { file: string; pack: Pack }[], problems: Problem[]) {
  const earn = packs.filter((p) => p.pack.type === "build" && trackOf(p.pack) === "earn");
  const byWeek = new Map(earn.filter((p) => p.pack.weekOf).map((p) => [p.pack.weekOf!, p.pack]));
  for (const { file, pack } of earn) {
    if (!pack.stage || pack.stage === 1 || !pack.weekOf) continue;
    const prevWeek = addDays(pack.weekOf, -7);
    const prev = byWeek.get(prevWeek);
    if (!prev || prev.modelId !== pack.modelId || prev.stage !== pack.stage - 1) {
      problems.push({
        file,
        rule: `earn pack stage ${pack.stage} of "${pack.modelId}" needs stage ${pack.stage - 1} of the same model in the previous week (${prevWeek})`,
      });
    }
  }
}

/** earn-models.json: schema, unique ids, and every done model has all 4 stages. */
export function validateEarnModels(raw: unknown, packs: Pack[]): Problem[] {
  const file = "earn-models.json";
  const problems: Problem[] = [];
  const parsed = EarnModels.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file, rule: `schema: ${issue.path.join(".")} — ${issue.message}` });
    }
    return problems;
  }
  const seen = new Set<string>();
  for (const m of parsed.data) {
    if (seen.has(m.id)) problems.push({ file, rule: `duplicate id "${m.id}"` });
    seen.add(m.id);
    if (m.status !== "done") continue;
    const stages = new Set(
      packs
        .filter((p) => p.type === "build" && trackOf(p) === "earn" && p.modelId === m.id)
        .map((p) => p.stage),
    );
    const missing = [1, 2, 3, 4].filter((n) => !stages.has(n));
    if (missing.length) {
      problems.push({
        file,
        rule: `"${m.id}" is done but is missing stage(s) ${missing.join(", ")}`,
      });
    }
  }
  return problems;
}

/** builder-topics.json: schema, unique ids, and every done topic has its build pack. */
export function validateBuilderTopics(raw: unknown, packs: Pack[]): Problem[] {
  const file = "builder-topics.json";
  const problems: Problem[] = [];
  const parsed = BuilderTopics.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file, rule: `schema: ${issue.path.join(".")} — ${issue.message}` });
    }
    return problems;
  }
  const seen = new Set<string>();
  const built = new Set(
    packs.filter((p) => p.type === "build" && trackOf(p) === "builder").map((p) => p.topicId),
  );
  for (const t of parsed.data) {
    if (seen.has(t.id)) problems.push({ file, rule: `duplicate id "${t.id}"` });
    seen.add(t.id);
    if (t.status === "done" && !built.has(t.id)) {
      problems.push({ file, rule: `"${t.id}" is done but no build pack has topicId "${t.id}"` });
    }
  }
  return problems;
}

export function validateCurriculum(raw: unknown, packs: Pack[]): Problem[] {
  const file = "mentor-curriculum.json";
  const problems: Problem[] = [];
  const parsed = Curriculum.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({ file, rule: `schema: ${issue.path.join(".")} — ${issue.message}` });
    }
    return problems;
  }
  const byId = new Map(packs.map((p) => [p.id, p]));
  const seen = new Set<string>();
  for (const item of parsed.data) {
    if (seen.has(item.id)) problems.push({ file, rule: `duplicate id "${item.id}"` });
    seen.add(item.id);
    if (item.status === "done") {
      const pack = byId.get(item.id);
      if (!pack)
        problems.push({ file, rule: `"${item.id}" is done but has no series/${item.id}.json` });
      else if (pack.origin !== "ai")
        problems.push({ file, rule: `"${item.id}" is done but its pack is not origin "ai"` });
    }
  }
  return problems;
}

export function validateQueue(raw: unknown, packIds: Set<string>): Problem[] {
  const problems: Problem[] = [];
  const parsed = Queue.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push({
        file: "queue.json",
        rule: `schema: ${issue.path.join(".")} — ${issue.message}`,
      });
    }
    return problems;
  }
  for (const item of parsed.data) {
    if (item.status === "done" && !packIds.has(item.id)) {
      problems.push({ file: "queue.json", rule: `"${item.id}" is done but has no pack file` });
    }
  }
  return problems;
}

export function formatProblem(p: Problem): string {
  return `${p.file}${p.cardId ? ` [${p.cardId}]` : ""}: ${p.rule}`;
}
