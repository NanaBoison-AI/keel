import { z } from "zod";

export const PillarId = z.enum([
  "family",
  "mind",
  "psychology",
  "character",
  "money",
  "world",
  "work",
  "body",
  "competence",
  "mentor",
]);
export type PillarId = z.infer<typeof PillarId>;

export const CardFormat = z.enum([
  "hook",
  "idea",
  "story",
  "quote",
  "fact",
  "challenge",
  "conversation",
  "reflection",
  "howto",
  "recap",
  "project", // Builder track: the Saturday weekend project (build packs only)
]);
export type CardFormat = z.infer<typeof CardFormat>;

const Ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Builder weekend project brief (build packs only). */
export const Project = z.object({
  goal: z.string().max(400),
  stack: z.array(z.string()).min(1).max(8),
  steps: z.array(z.string().max(200)).min(3).max(10),
  doneWhen: z.array(z.string().max(200)).min(1).max(6),
  stretch: z.array(z.string().max(200)).max(4).optional(),
  teardown: z.string().max(300).optional(),
});
export type Project = z.infer<typeof Project>;

const EarnText = z.string().max(220);
/** Earn track: the weekday task (~2 h). */
export const Task = z.object({
  minutes: z.number().int().min(15).max(150),
  steps: z.array(z.string().max(200)).min(2).max(6),
});
export type Task = z.infer<typeof Task>;
/** Earn track: the honesty box on stage 1, Monday. */
export const Economics = z.object({
  startupCost: EarnText,
  timeToFirstSale: EarnText,
  paymentRoute: EarnText,
  commonFailure: EarnText,
  suits: EarnText,
  notFor: EarnText,
});
export type Economics = z.infer<typeof Economics>;
/** Earn track: the go/no-go on stage 4, Sunday. */
export const Decision = z.object({
  goIf: z.array(z.string().max(200)).min(2).max(5),
  stopIf: z.array(z.string().max(200)).min(2).max(5),
});
export type Decision = z.infer<typeof Decision>;

export const Card = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  pillar: PillarId,
  format: CardFormat,
  hook: z.string().min(10).max(140),
  body: z.string().min(20).max(900),
  deeper: z.string().max(2200).optional(),
  quote: z.object({ text: z.string().max(400), attribution: z.string() }).optional(),
  source: z.object({ ref: z.string().optional(), url: z.string().url().optional() }).optional(),
  mixable: z.boolean().default(true),
  version: z.number().int().min(1).default(1),
  // Builder track (build packs only):
  releaseOn: Ymd.optional(), // local date the card becomes visible
  code: z.object({ language: z.string(), snippet: z.string().max(1500) }).optional(),
  project: Project.optional(),
  // Earn track only:
  task: Task.optional(),
  economics: Economics.optional(),
  decision: Decision.optional(),
});
export type Card = z.infer<typeof Card>;

export const Pack = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  type: z.enum(["book", "briefing", "series", "standalone", "build"]),
  title: z.string(),
  author: z.string().optional(),
  year: z.number().int().optional(),
  pillar: PillarId,
  origin: z.enum(["source", "ai"]).default("source"), // "ai" = original lessons written by Claude (Mentor pillar)
  publicDomain: z.boolean().default(false),
  translation: z.string().optional(),
  summary: z.string().max(200),
  estMinutes: z.number().int().min(1),
  version: z.number().int().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string().optional(),
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })).optional(),
  weekOf: Ymd.optional(), // build packs: the Monday of the week
  topicId: z.string().optional(), // builder weeks: id in builder-topics.json
  // build packs: which Mentor track. Missing means "builder" (see trackOf in src/lib/release.ts).
  track: z.enum(["builder", "earn"]).optional(),
  modelId: z.string().optional(), // earn weeks: id in earn-models.json
  stage: z.number().int().min(1).max(4).optional(), // earn weeks: week n of the model's 4
  cards: z.array(Card).min(1),
});
export type Pack = z.infer<typeof Pack>;
export type PackType = Pack["type"];

export const QueueItem = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  author: z.string(),
  year: z.number().int(),
  pillar: PillarId,
  publicDomain: z.boolean(),
  translation: z.string().optional(),
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  note: z.string().optional(),
});
export type QueueItem = z.infer<typeof QueueItem>;
export const Queue = z.array(QueueItem);

export const CurriculumItem = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), // pack id / filename in content/series/
  title: z.string(),
  group: z.enum(["think", "self", "people", "life"]),
  brief: z.string().max(300), // the angle the lesson should take
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  note: z.string().optional(),
});
export type CurriculumItem = z.infer<typeof CurriculumItem>;
export const Curriculum = z.array(CurriculumItem);

export const BuilderTopic = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  group: z.enum(["ai-foundations", "ai-systems", "ai-on-aws", "ai-at-work", "core-systems"]),
  brief: z.string().max(300),
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  timely: z.boolean().default(false), // added by the task because of something new that week
  note: z.string().optional(),
});
export type BuilderTopic = z.infer<typeof BuilderTopic>;
export const BuilderTopics = z.array(BuilderTopic);

export const EarnModel = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  brief: z.string().max(400),
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  timely: z.boolean().default(false),
  note: z.string().optional(), // e.g. why skipped, or the reader's go/no-go result
});
export type EarnModel = z.infer<typeof EarnModel>;
export const EarnModels = z.array(EarnModel);

export const PACK_FOLDERS: Record<PackType, string> = {
  book: "books",
  briefing: "briefings",
  series: "series",
  standalone: "standalone",
  build: "builds",
};

export interface IndexEntry {
  id: string;
  type: PackType;
  title: string;
  author?: string;
  pillar: PillarId;
  version: number;
  path: string;
  cardCount: number;
  estMinutes: number;
  expiresAt?: string;
  weekOf?: string;
  topicId?: string;
  track?: "builder" | "earn";
  modelId?: string;
  stage?: number;
}
export interface ContentIndex {
  generatedAt: string;
  packs: IndexEntry[];
}
