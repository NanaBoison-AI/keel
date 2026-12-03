import {
  BuilderTopics,
  Curriculum,
  Pack,
  Queue,
  PACK_FOLDERS,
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
}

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
    if (pack.type === "briefing") {
      if (!pack.expiresAt) problems.push({ file, rule: "briefing requires expiresAt" });
      if (!pack.sources?.length)
        problems.push({ file, rule: "briefing requires non-empty sources" });
      if (!/^\d{4}-w\d{2}$/.test(pack.id))
        problems.push({ file, rule: "briefing id must be YYYY-wNN" });
    }
  }

  return { problems, packs: packs.map((p) => p.pack) };
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Builder week rules (see CLAUDE.md §5 and §9c). */
function validateBuild(
  file: string,
  pack: Pack,
  ctx: ValidateContext,
  buildWeeks: Map<string, string>,
  problems: Problem[],
) {
  const bad = (rule: string, cardId?: string) =>
    problems.push({ file, cardId, rule: `build pack ${rule}` });
  if (pack.origin !== "ai") bad('must have origin "ai"');
  if (pack.pillar !== "mentor") bad('must have pillar "mentor"');
  for (const c of pack.cards)
    if (c.pillar !== "mentor") bad('cards must have pillar "mentor"', c.id);

  const idMatch = /^build-(\d{4}-w\d{2})$/.exec(pack.id);
  if (!idMatch) bad("id must be build-YYYY-wNN");
  if (!pack.weekOf) bad("requires weekOf (the Monday of its ISO week)");
  else {
    if (mondayOf(pack.weekOf) !== pack.weekOf) bad(`weekOf ${pack.weekOf} must be a Monday`);
    if (idMatch && isoWeekId(pack.weekOf) !== idMatch[1]) {
      bad(`weekOf ${pack.weekOf} is in ISO week ${isoWeekId(pack.weekOf)}, not ${idMatch[1]}`);
    }
    const other = buildWeeks.get(pack.weekOf);
    if (other) bad(`duplicate build pack for weekOf ${pack.weekOf} (also ${other})`);
    buildWeeks.set(pack.weekOf, file);
  }
  if (!pack.topicId) bad("requires topicId");
  else if (!ctx.topicIds) bad("needs content/builder-topics.json to check topicId");
  else if (!ctx.topicIds.has(pack.topicId))
    bad(`topicId "${pack.topicId}" is not in builder-topics.json`);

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
    if (i <= 4 && !c.source?.url) bad(`${day} card requires source.url`, c.id);
  });
  if (!pack.sources?.length) bad("requires non-empty sources");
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
  const built = new Set(packs.filter((p) => p.type === "build").map((p) => p.topicId));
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
