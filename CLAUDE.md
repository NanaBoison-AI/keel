# CLAUDE.md — Keel

> **Keel** — the part of a ship that keeps it steady in rough water.
> A swipe-to-read app that replaces doomscrolling with short, real, well-sourced
> reading on what makes a man: family, character, mind, money, the world, and more.

This file is the single source of truth for building and maintaining Keel.
It is read by **Claude Code** (building the app) and by **scheduled Claude tasks**
(generating content). Follow it exactly. If something here is ambiguous, choose the
simplest option that respects the Product Principles, and note the decision in
`docs/DECISIONS.md`.

---

## 1. Product principles (non-negotiable)

1. **Real books, real content — except Mentor, which is honestly labelled.** Every card in
   the nine book pillars summarizes an actual, well-known book. No invented quotes,
   statistics, studies, chapters or anecdotes. The **Mentor** pillar is the only exception:
   original lessons written by Claude, always labelled "Written by Claude" (see §9b).
   Mentor's **Builder** track is also written by Claude but is researched against current
   official documentation and sourced on every lesson card (see §9c).
2. **It has an end.** The daily stack finishes with "You're done for today." No infinite feed.
3. **Never boring, never a chore.** Hooks first, varied formats, no guilt mechanics
   (no punishing streaks, no red badges, no nagging notifications).
4. **Reading only.** No audio. Optimized for one-handed reading on a train or bus.
5. **Offline-first.** Commutes lose signal. Everything already downloaded must work offline.
6. **Private by default.** Personal data stays on the device. No accounts, no analytics,
   no third-party trackers.
7. **No AI at runtime.** The app has no API keys and makes no LLM calls. All content is
   generated ahead of time by scheduled Claude tasks and committed as JSON.

---

## 2. Pillars

Every card belongs to exactly one pillar. Nine are book-based; **Mentor** is AI-written. IDs are fixed; do not rename them.

| id           | Label                  | Default weight | Covers                                                         |
| ------------ | ---------------------- | -------------: | -------------------------------------------------------------- |
| `family`     | Family & Relationships |             15 | Marriage, fatherhood, friendship, communication, conflict      |
| `mind`       | Mind                   |             10 | Mental models, decision-making, logic, biases                  |
| `psychology` | Psychology             |             10 | Emotions, motivation, behavior, self-understanding             |
| `character`  | Character              |             10 | Discipline, courage, integrity, Stoicism, purpose              |
| `money`      | Money                  |             10 | Personal finance, investing, income                            |
| `world`      | The World              |             10 | Economy, geopolitics, history; weekly briefing                 |
| `work`       | Work & Productivity    |             10 | Focus, career, leadership, negotiation, habits                 |
| `body`       | Body                   |              8 | Strength, sleep, nutrition, energy                             |
| `competence` | Competence             |              7 | Practical skills: home repair, cooking, first aid, car, crisis |
| `mentor`     | Mentor                 |             10 | Original AI-written lessons. Life track: "Things I would teach a human whom I want to succeed in life". Builder track: one tech topic a week for a systems developer (AI at work, databases, AWS, DevOps, APIs). Earn track: making side income with AI, one model over 4 weeks. |

Weights are user-adjustable in Settings (they must always sum to 100; the UI normalizes).

---

## 3. Tech stack

| Concern             | Choice                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| Language            | TypeScript (strict)                                                                              |
| Framework           | React 18+ with Vite                                                                              |
| Styling             | Tailwind CSS                                                                                     |
| Gestures / motion   | `motion` (Framer Motion) + `@use-gesture/react`                                                  |
| Routing             | `react-router` (hash or browser routing; Cloudflare Pages SPA fallback)                          |
| Local data          | IndexedDB via `dexie` (+ `dexie-react-hooks`)                                                    |
| PWA / offline       | `vite-plugin-pwa` (Workbox)                                                                      |
| Schema / validation | `zod`                                                                                            |
| Fonts               | Self-hosted via `@fontsource` — headings: **Fraunces** (soft, warm serif); body and UI: **Nunito** (rounded sans) |
| Tests               | `vitest` + `@testing-library/react`                                                              |
| Lint / format       | ESLint + Prettier                                                                                |
| Hosting             | Cloudflare Pages (auto-deploy on push to `main`)                                                 |
| CI                  | GitHub Actions (validate + test + build on every push and PR)                                    |

Node version: 22 (pin in `.nvmrc` and `package.json` `engines`).

No backend. No database server. No environment secrets.

---

## 4. Repository layout

```
/
├── CLAUDE.md                 ← this file
├── docs/
│   └── DECISIONS.md          ← short log of non-obvious decisions
├── content/                  ← ALL app content (written mostly by scheduled tasks)
│   ├── books/                ← one JSON pack per book, e.g. meditations.json
│   ├── briefings/            ← weekly briefings, e.g. 2026-w46.json
│   ├── series/               ← multi-card themed series, e.g. better-listener.json
│   ├── standalone/           ← loose cards grouped by pillar, e.g. family.json
│   ├── builds/               ← weekly Mentor packs: Builder build-2026-w50.json, Earn earn-2026-w50.json
│   ├── queue.json            ← books waiting to be generated (NOT shipped to the app)
│   ├── mentor-curriculum.json ← Mentor lesson topics (NOT shipped)
│   ├── builder-topics.json   ← Builder topic backlog (NOT shipped)
│   └── earn-models.json      ← Earn model backlog (NOT shipped)
├── schema/
│   └── content.ts            ← zod schemas (single source of truth for content shape)
├── scripts/
│   ├── validate-content.ts   ← validates every pack + cross-file rules
│   └── build-index.ts        ← generates dist content + index.json at build time
├── public/                   ← icons, manifest assets
├── src/
│   ├── app/                  ← routes/screens
│   ├── components/           ← Card, CardStack, TabBar, PillarChip, ...
│   ├── lib/
│   │   ├── content.ts        ← fetching/caching packs, index handling
│   │   ├── db.ts             ← Dexie schema
│   │   ├── mix.ts            ← daily mix algorithm (pure, unit-tested)
│   │   └── backup.ts         ← export/import personal data
│   └── styles/
├── .github/workflows/ci.yml
└── package.json
```

### npm scripts (must exist)

| Script        | Does                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------- |
| `dev`         | Vite dev server                                                                                     |
| `validate`    | `tsx scripts/validate-content.ts` — exits non-zero on any error                                     |
| `build:index` | `tsx scripts/build-index.ts` — copies packs to `dist/content/` and writes `dist/content/index.json` |
| `build`       | `npm run validate && vite build && npm run build:index`                                             |
| `test`        | vitest run                                                                                          |
| `lint`        | eslint                                                                                              |

**Important:** `index.json` is **generated at build time**, never hand-written and never
committed. Scheduled tasks only add or edit pack files. This removes a whole class of errors.

---

## 5. Content schema

Define these in `schema/content.ts` with zod and export the inferred TS types.
The app, the validator and the scheduled tasks all use this shape.

```ts
const PillarId = z.enum([
  "family",
  "mind",
  "psychology",
  "character",
  "money",
  "world",
  "work",
  "body",
  "competence",
  "mentor", // AI-written lessons; see §9b
]);

const CardFormat = z.enum([
  "hook", // opening card of a deck: why this matters
  "idea", // one core idea, explained
  "story", // a story / example / historical anecdote from the source
  "quote", // a quote (public-domain sources freely; modern sources: rules in §9)
  "fact", // a surprising, sourced fact
  "challenge", // "try this today" — a small concrete action
  "conversation", // a question to ask your partner / kids / friend
  "reflection", // a question to think about
  "howto", // practical steps (mostly the competence pillar)
  "recap", // closing card: the 3 things to remember
  "project", // Builder weekend project (build packs only)
]);

const Card = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), // `${packId}-${nn}`, permanent, never reused
  pillar: PillarId,
  format: CardFormat,
  hook: z.string().min(10).max(140), // the first line the reader sees
  body: z.string().min(20).max(900), // ~40–140 words; light markdown: **bold**, *italic*, lists
  deeper: z.string().max(2200).optional(), // revealed on tap; ~100–350 words
  quote: z
    .object({
      text: z.string().max(400),
      attribution: z.string(), // e.g. "Marcus Aurelius, Meditations 2.1 (trans. George Long)"
    })
    .optional(),
  source: z
    .object({
      ref: z.string().optional(), // e.g. "Book 2, §1" or "Ch. 3: The Four Horsemen"
      url: z.string().url().optional(), // required for briefing cards
    })
    .optional(),
  mixable: z.boolean().default(true), // may appear in the daily mix outside its deck
  version: z.number().int().min(1).default(1),
  // Builder track only (build packs):
  releaseOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // local date the card unlocks
  code: z.object({ language: z.string(), snippet: z.string().max(1500) }).optional(),
  project: z
    .object({
      goal: z.string().max(400),
      stack: z.array(z.string()).min(1).max(8),
      steps: z.array(z.string().max(200)).min(3).max(10),
      doneWhen: z.array(z.string().max(200)).min(1).max(6),
      stretch: z.array(z.string().max(200)).max(4).optional(),
      teardown: z.string().max(300).optional(), // how to remove cloud resources
    })
    .optional(),
  // Earn track only (earn weeks):
  task: z // Mon–Fri: the ~2 h task
    .object({
      minutes: z.number().int().min(15).max(150),
      steps: z.array(z.string().max(200)).min(2).max(6),
    })
    .optional(),
  economics: z // stage 1 Monday: the honesty box (each field z.string().max(220))
    .object({ startupCost, timeToFirstSale, paymentRoute, commonFailure, suits, notFor })
    .optional(),
  decision: z // stage 4 Sunday: the go/no-go
    .object({
      goIf: z.array(z.string().max(200)).min(2).max(5),
      stopIf: z.array(z.string().max(200)).min(2).max(5),
    })
    .optional(),
});

const Pack = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/), // must equal the filename without .json
  type: z.enum(["book", "briefing", "series", "standalone", "build"]), // build → content/builds/
  title: z.string(),
  author: z.string().optional(), // required for books
  year: z.number().int().optional(), // original publication year (books)
  pillar: PillarId, // primary pillar of the pack
  origin: z.enum(["source", "ai"]).default("source"), // "ai" = written by Claude (Mentor only)
  publicDomain: z.boolean().default(false),
  translation: z.string().optional(), // e.g. "George Long (1862)" for public-domain translations
  summary: z.string().max(200), // one line shown in Library
  estMinutes: z.number().int().min(1), // ~ cards × 0.75
  version: z.number().int().min(1), // bump on ANY change to the pack
  createdAt: z.string(), // ISO date
  updatedAt: z.string(), // ISO date
  expiresAt: z.string().optional(), // briefings only: createdAt + 21 days
  sources: z.array(z.object({ title: z.string(), url: z.string().url() })).optional(), // briefings, builds
  weekOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // builds: the Monday of the week
  topicId: z.string().optional(), // Builder weeks: id in builder-topics.json
  track: z.enum(["builder", "earn"]).optional(), // build packs; missing = "builder"
  modelId: z.string().optional(), // Earn weeks: id in earn-models.json
  stage: z.number().int().min(1).max(4).optional(), // Earn weeks: week n of the model's 4
  watch: Watch.optional(), // books, briefings, Life lessons: the animated Watch script (§9e)
  cards: z.array(Card).min(1),
});
```

### Watch scripts (`watch`)

A Watch is a small script the app animates itself (no video, no audio; see §9e):

```ts
const SceneBase = {
  id: z.string().regex(/^[a-z0-9-]+$/), // unique within the watch
  duration: z.number().int().min(3).max(20), // seconds on screen
  cardRef: z.string().optional(), // id of the card this scene retells (for "Open card")
};
const Scene = z.discriminatedUnion("type", [
  { type: "title", kicker?: ≤40, title: ≤80, subtitle?: ≤120 },
  { type: "statement", text: ≤140, emphasis?: ≤40 }, // emphasis is a substring of text
  { type: "list", title: ≤80, items: 2–5 × ≤80 },
  { type: "compare", title?: ≤80, left/right: { label: ≤30, points: 1–4 × ≤70 } },
  { type: "number", value: ≤16, label: ≤80, context?: ≤120 },
  { type: "flow", title?: ≤80, steps: 2–6 × ≤50 },
  { type: "cycle", title?: ≤80, steps: 3–6 × ≤40 },
  { type: "timeline", title?: ≤80, events: 2–6 × { when: ≤24, what: ≤80 } },
  { type: "chart", kind: "bar" | "line", title: ≤80, unit?: ≤12,
    points: 2–8 × { label: ≤16, value: number }, sourceNote: ≤100 },
  { type: "quote", text: ≤240, attribution: ≤100 },
  { type: "action", title: ≤40, text: ≤160 }, // "Try this"
  { type: "recap", items: exactly 3 × ≤90 },
]); // each with ...SceneBase; the exact zod is in schema/content.ts
const Watch = z.object({
  version: z.number().int().min(1), // bump when the watch changes
  scenes: z.array(Scene).min(6).max(30),
});
```

`WATCH_REQUIRED_FROM` (in `schema/content.ts`) is the date the Watch feature shipped: books,
briefings and Life lessons with `createdAt` on or after it must have a `watch`; older packs get one
from the backfill task. `index.json` entries carry `watchSeconds` (the sum of scene durations) for
packs with a Watch.

`index.json` entries also carry `weekOf`, `topicId`, `track`, `modelId` and `stage` for build
packs. A Builder week's `title` is the topic title (the app shows "Week 50 · <topic>"); an Earn
week's `title` is the model title (the app shows "<model> · Week 2 of 4").

### Cross-file rules enforced by `validate-content.ts`

- Filename (without `.json`) equals `pack.id`; pack is in the folder matching its `type`.
- Every card id is unique across **all** packs and starts with `${pack.id}-`.
- Books: `author` and `year` required; 10–20 cards; first card `format: "hook"`,
  last card `format: "recap"`; `hook` and `recap` cards have `mixable: false`.
- Briefings: `expiresAt` required; every card has `source.url`; `sources` non-empty;
  id format `YYYY-wNN`.
- Standalone packs: `pillar` matches every card's pillar.
- Card `quote` on a pack with `publicDomain: false` → `quote.text` must be ≤ 15 words,
  and at most **one** quote card per pack (see §9).
- No duplicate `hook` text across all packs.
- `pack.pillar === "mentor"` ⇔ `pack.origin === "ai"`. In an `ai` pack every card has
  `pillar: "mentor"`; in a `source` pack no card does.
- `ai` packs other than build packs (Life lessons): `type` must be `"series"` (in
  `content/series/`); no `author`, no `year`; `publicDomain` false; **no card may have a
  `quote`** and **no card may have `source`**; 6–10 cards; first card `format: "hook"` and last
  `format: "recap"` (both `mixable: false`); at least one `challenge` or `reflection` card.
- Build packs (`type: "build"`, both tracks): `origin: "ai"`, `pillar: "mentor"`, every card
  `pillar: "mentor"`; id `build-YYYY-wNN` (Builder) or `earn-YYYY-wNN` (Earn), and `weekOf` is
  the Monday of that ISO week; exactly **7 cards**, card *i* (0–6) has `releaseOn = weekOf + i
  days`, all `mixable: false`; card 5 (Saturday) is `format: "project"` with `project`, and no
  other card has either; card 6 (Sunday) is `format: "recap"`; non-empty `sources`; no `quote`
  anywhere; at most one pack per **(track, weekOf)**.
- Builder weeks only: `topicId` required and in `builder-topics.json`; cards 0–4 each have
  `source.url`; `code` is Builder-only.
- Earn weeks only: `modelId` in `earn-models.json`, `stage` 1–4, no `topicId`; cards 0–4 each
  have a `task` (and only they may); card 0 has `source.url`; stage 1 card 0 has `economics`
  (allowed nowhere else); stage 4 card 6 has `decision` (allowed nowhere else); stage *n > 1*
  requires the same `modelId` at stage *n−1* in the previous week.
- `releaseOn`, `code`, `project` and the `project` format are only allowed in build packs;
  `task`, `economics`, `decision`, `track`, `modelId` and `stage` only in Earn/build packs as above.
- `earn-models.json` validates against its own schema (below); every `done` model has all 4
  stages (an `in_progress` model may be partial).
- `builder-topics.json` validates against its own schema (below) and every `done` topic has a
  build pack with that `topicId`.
- `mentor-curriculum.json` validates against its own schema (below) and every `done` entry
  has `content/series/<id>.json` with `origin: "ai"`.
- `queue.json` validates against its own schema (below) and every `done` entry has a pack file.
- **Watch** (`watch`, §9e):
  - Allowed only on `book`, `briefing`, and `series` packs with `origin: "ai"` (Life lessons);
    forbidden on `standalone`, `build` and source series.
  - Required on those packs when `createdAt >= WATCH_REQUIRED_FROM`; optional on older packs.
  - Books: 15–30 scenes, 180–420 s in total. Briefings: 8–20 scenes, 90–240 s. Life lessons:
    6–14 scenes, 60–200 s.
  - First scene `title`, last `recap`; scene ids unique; `cardRef`, when present, is a card in the
    same pack.
  - Grounding: every `number.value` appears verbatim in some card's `hook`, `body`, `deeper` or
    `quote.text` in the same pack; every `chart` has a `cardRef`; `emphasis` is a substring of its
    scene's `text`.
  - Quotes: Life lessons have no `quote` scenes. With `publicDomain: false`, a `quote` scene is
    ≤ 15 words and equals the text of the pack's quote card. With `publicDomain: true`, it must be
    taken from a quote already in the pack's cards. A Watch never adds a new quote.
- Fail with a clear, human-readable message naming file, card id and rule.

### `content/queue.json`

```ts
const QueueItem = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), // becomes the pack id / filename
  title: z.string(),
  author: z.string(),
  year: z.number().int(),
  pillar: PillarId,
  publicDomain: z.boolean(),
  translation: z.string().optional(),
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  note: z.string().optional(), // e.g. why skipped
});
const Queue = z.array(QueueItem); // processed top to bottom
```

### `content/mentor-curriculum.json`

```ts
const CurriculumItem = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), // pack id / filename in content/series/
  title: z.string(), // e.g. "How to learn anything"
  group: z.enum(["think", "self", "people", "life"]),
  brief: z.string().max(300), // the angle the lesson should take
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  note: z.string().optional(),
});
```

Like `queue.json`, it is not shipped to the app.

### `content/builder-topics.json`

```ts
const BuilderTopic = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  group: z.enum(["ai-foundations", "ai-systems", "ai-on-aws", "ai-at-work", "core-systems"]),
  brief: z.string().max(300),
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  timely: z.boolean().default(false), // added by the task because of something new that week
  note: z.string().optional(),
});
const BuilderTopics = z.array(BuilderTopic); // processed top to bottom
```

Not shipped to the app either.

### `content/earn-models.json`

```ts
const EarnModel = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  brief: z.string().max(400),
  status: z.enum(["queued", "in_progress", "done", "skipped"]),
  timely: z.boolean().default(false),
  note: z.string().optional(), // e.g. why skipped, or the reader's go/no-go result
});
const EarnModels = z.array(EarnModel); // processed top to bottom
```

Not shipped to the app.

---

## 6. The app

### Screens (bottom tab bar, 4 tabs + settings in header)

1. **Today** — the daily stack (Quick mode).
   - 12 cards by default (user setting 8–15), built by the mix algorithm (§7).
   - Progress dots at top. Final screen: **"You're done for today."** with options:
     "Start a Journey" and "See what you saved". No auto-refill.
   - The stack is deterministic for the day: reopening the app shows the same stack
     and resumes position.
   - **Builder card:** when the Builder track is on and a build card has `releaseOn` = today,
     it is pinned as the **first** card, on top of the normal stack (12 + 1; it takes no slot and
     doesn't affect weights). If the build pack arrives after the stack was built, it is inserted
     at the reader's current position (the next card they see), never duplicated. It counts
     toward "done for today" like any other card.
   - **Earn card:** the same for the Earn track, pinned right after the Builder card (12 + 2
     when both are on). Each track's card is inserted, kept and removed independently.
2. **Journey** — for long sessions (commutes).
   - **Continue** the current deck (resume at last card).
   - **This week** — latest non-expired briefing, if any.
   - **Up Next** — 3 suggested unstarted decks, ranked by pillar weight × affinity,
     favoring pillars underrepresented in recent reading.
   - **This week's build** (top, when the Builder track is on and a build pack exists for the
     current week): topic, released days (each opens its card), locked days as "Unlocks Thu"
     with no content, and from Saturday the weekend project's progress.
   - **This week's earn** (below it, when the Earn track is on): the same for the current Earn
     week, shown as "<model> · Week n of 4", with the weekend sprint's progress from Saturday.
   - In-deck view: same card UI and the same progress stepper (dots) as Today, with a "← deck title"
     link above it (no "Card 7 of 16" count), finish screen with recap and "Next deck".
3. **Library** — browse all packs, grouped/filterable by pillar and type.
   Show title, author, year, minutes, progress bar, "Public domain" badge where true.
   Build packs show as **"Build week"** under Mentor, titled "Week 50 · <topic>", with
   "Written by Claude". Past weeks are fully readable; the current week shows released cards only;
   a week with nothing released yet is hidden. Earn weeks show as **"Earn week"** (filter
   "Earn"), titled "<model> · Week n of 4", grouped by model in stage order.
4. **Notebook** — saved cards, grouped by pack, filterable by pillar. Saved cards store a
   **snapshot** of the card text, so they survive briefing expiry or pack edits.
5. **Settings** — pillar weights (sliders, auto-normalized to 100), daily stack size,
   text size (4 steps), theme (system / light / dark), reset "less like this" signals,
   **Backup** (export JSON file) and **Restore** (import JSON file), keep screen on while
   reading, **Builder track** and **Earn track** toggles (default on; off = no pinned card and no
   Journey section for that track, packs stay in the Library), About.
   Earn cards render the weekday `task` ("About 2 h" + a checklist), the stage 1 `economics` box,
   the Saturday sprint ("Weekend sprint (~10 h)", "Tools") and the stage 4 `decision` ("Keep
   going if…" / "Stop if…", checkable). All checks are saved in `projectChecks` by card id.
6. **Watch** (`/watch/:packId`, `src/app/Watch.tsx`) — the animated ~5-minute retelling of a
   book, briefing or Life lesson (§9e), played from the pack's `watch` script.
   - **Entry points:** a **"Watch · 5 min"** button (play icon; minutes from the Watch's total
     duration) on Library rows and on Journey's Continue item and "This week" briefing; inside a
     deck, a play button beside the bookmark (see Card interaction). Packs without a `watch` show
     neither.
   - **Player:** full screen (no header or tab bar), safe areas honoured, screen kept on (wake
     lock) while playing. A segmented progress bar at the top (one segment per scene, filling over
     its `duration`). Tap the right half = next scene, left half = previous; press and hold =
     pause, release = resume; swipe down or the close button = exit. A visible play/pause button
     and keys (space, ←, →, Esc) do the same. Scene text is announced in an `aria-live="polite"`
     region; screen-reader-only Previous/Next buttons.
   - **Paused** (button or space): "Resume", "Open card" (when the scene has a `cardRef`: opens
     the deck at that card), "Read the deck", "Close".
   - **End:** the recap stays up with "Read the full deck", "Save the recap" (a Notebook snapshot
     of the three recap items) and "Watch again".
   - **Resume:** the position is saved in `watchProgress`; a Watch whose `version` changed, or
     that was watched to the end, starts from the first scene.
   - **Reduced motion:** no movement or scaling; scenes crossfade and still auto-advance.
   - **Templates:** one component per scene type in `src/components/watch/`. Text never
     overflows at 360×640 or on a large phone, light or dark. A dev-only route,
     `/dev/watch-gallery`, plays every scene type with worst-case (max-length) text.
7. **Release rule:** a card with `releaseOn` is shown nowhere (Today, decks, Library, Journey,
   mix) before that local date (`isReleased` in `src/lib/release.ts`). Build packs never enter
   the daily mix.

### Card interaction

Navigation is horizontal everywhere (Today and decks). There are no vertical swipes: a card whose
text is long simply scrolls.

The card follows the finger while you drag it. Released past a threshold (or flicked) it slides off
in the swipe direction while the next card slides in from the other side, like turning a page; a
short drag springs back. Cards never fade in or out (that read as a blink); with
`prefers-reduced-motion` they crossfade instead.

| Gesture     | Action                                                           | Button equivalent                                             |
| ----------- | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Swipe left  | Next card                                                        | none on screen (keyboard ←/→, screen-reader buttons)          |
| Swipe right | Previous card                                                    | none on screen (keyboard ←/→, screen-reader buttons)          |
| Tap card    | Expand/collapse `deeper` (if present)                            | "Read more"                                                   |
| Double-tap  | Save to Notebook (brief bookmark animation)                      | Bookmark icon                                                 |
| —           | "Less like this" (records feedback, advances, Undo toast for 4s) | Thumbs-down icon beside the bookmark                          |
| —           | **Today only:** open the book the card comes from                | Open-book icon between the thumbs-down and the bookmark; also the footer link "From … → Continue" |

- Today's controls are three round buttons in the bottom third: thumbs-down, open book, bookmark.
  Decks have thumbs-down and bookmark (the open-book button would point at the deck you are in).
  A deck whose pack has a Watch also gets a **play** button beside the bookmark (thumbs-down,
  play, bookmark) that opens the Watch.
- Every gesture must have an accessible alternative: a visible control, or (swipes) keyboard
  arrows and screen-reader-only buttons.
- Card footer shows: pillar chip, pack title (tappable → opens deck), and `source.ref`.
- Daily-mix cards from a book show "From _Deep Work_ → Continue the book".
- Respect `prefers-reduced-motion` (crossfade instead of slide).

### Reading experience (this is the product — get it right)

- Body text: Nunito (rounded sans), ~18–20px base, line-height ~1.6, max ~38em measure, generous padding.
- Hooks and headings: Fraunces, bold.
- Hook in larger, bolder type at the top of the card.
- Card fits on one screen; `deeper` scrolls inside the card.
- Dark mode is first-class (early mornings on trains), not an afterthought.
- One-handed: primary controls in the bottom third of the screen.

### Visual identity

- Friendly and warm, still nautical ("sunlit harbour"), never stern. Palette: soft harbour
  navy (text, and the dark-mode background), warm cream "paper", sea blue for actions and
  links, sunny amber as the highlight. Each pillar gets a soft pastel chip colour.
- App icon: a simple, original abstract keel/hull mark (draw an SVG; no stock icons).
- No emojis in UI chrome.

### Mobile-native polish (required)

- `viewport-fit=cover`, honor safe-area insets (notch, home indicator).
- Use `100dvh`, not `100vh`.
- `overscroll-behavior: none` on the card stack (no pull-to-refresh hijack).
- `-webkit-tap-highlight-color: transparent`; `user-select: none` on controls only
  (body text stays selectable).
- Inputs ≥16px font (no iOS zoom). No hover-only affordances.
- `theme-color` meta matches the current theme.

---

## 7. Daily mix algorithm (`src/lib/mix.ts`)

Pure function, fully unit-tested:

```ts
buildDailyStack({ date, packs, weights, affinity, seen, size }): CardRef[]
```

1. **Seeded RNG** from the date string (`YYYY-MM-DD`) so the stack is stable for the day.
2. **Candidate pool:** all cards with `mixable: true` from non-expired packs, excluding
   cards seen in the last 90 days and cards with "less like this" feedback.
   The latest briefing contributes at most 2 cards per day.
3. **Effective weight per pillar** = user weight × affinity, where affinity is in
   **[0.7, 1.3]** (clamped, so balance is preserved). Affinity rises with saves/expands
   and falls with "less like this"; decays slowly toward 1.0 over ~30 days.
4. **Allocate slots** to pillars by largest-remainder method on effective weights.
   Family always gets ≥ 1 slot when it has candidates.
5. **Pick cards** within each pillar randomly (seeded), preferring formats not yet used today.
6. **Order:** no two consecutive cards from the same pillar or same format where avoidable;
   start with an `idea`, `story` or `fact`; end with a `challenge`, `conversation` or `reflection`.
7. If a pillar has no candidates, redistribute its slots to the others.
8. If the total pool is smaller than `size`, return what exists (the "done" screen still shows).

---

## 8. Data, offline and updates

### Content delivery

- Build step copies all packs (except `queue.json`) to `dist/content/...` and writes
  `dist/content/index.json`:
  `{ generatedAt, packs: [{ id, type, title, author, pillar, version, path, cardCount, estMinutes, expiresAt?, watchSeconds? }] }`.
- On app launch (and when returning to foreground, at most every 30 min):
  fetch `index.json` (network-first, fall back to cache), then download any pack whose
  `version` is newer than the cached one. Packs are small; download all of them.
- Workbox: precache the app shell; runtime-cache `/content/**` with
  StaleWhileRevalidate; keep `index.json` NetworkFirst with a 3s timeout.
- Store downloaded packs in IndexedDB too (source of truth for reading offline).
- Show a subtle "Updated: 2 new decks" toast when new content arrives. No modal.
- Removed packs: keep the user's progress and Notebook snapshots; hide the pack.

### Personal data (Dexie, `src/lib/db.ts`)

```
packs     : id, version, json                    (cached content)
progress  : packId, cardIndex, startedAt, completedAt?
seen      : cardId, seenAt
saves     : cardId, packId, savedAt, snapshot (hook, body, deeper, quote, source, packTitle, pillar)
feedback  : cardId, pillar, signal ("less" | "expand" | "save"), at
daily     : date, cardIds[], position
settings  : key, value
projectChecks : cardId, checkedSteps[]          (Builder/Earn checklists)
watchProgress : packId, sceneIndex, watchedAt?, watchVersion   (Watch resume; v3)
```

- **Backup:** export all personal tables (not `packs`) as `keel-backup-YYYY-MM-DD.json`.
- **Restore:** validate with zod, then replace. Confirm before overwriting.
- Request `navigator.storage.persist()` on first run.

---

## 9. Content rules (for scheduled tasks and any content edits)

### Accuracy

- Only widely read, well-documented books. Cover the **core arguments, frameworks and
  stories** of the book — not page-level trivia.
- **Never invent** quotes, numbers, studies, names, chapter titles or anecdotes.
  If you are not confident a detail is in the book, leave it out.
- `source.ref` must point to a real part of the book (book/chapter/section). If unsure of
  the exact chapter, use a broader ref (e.g. "Part II") rather than guessing.
- **Verification pass (mandatory):** after drafting a pack, re-read every card as a skeptical
  editor and check each claim against what is reliably known about the source (search the
  web for confirmation where useful). Delete or soften anything that cannot be backed up.
- Briefings: only facts from sources fetched that week; every card has `source.url`.
  Present contested topics neutrally. No predictions stated as fact, no investment advice.

### Copyright

- **Public-domain works** (published before 1929 in the US, or public-domain translations
  such as George Long's 1862 _Meditations_): quotes from the public-domain text are fine.
  Set `publicDomain: true` and `translation` where relevant. Never quote a modern,
  copyrighted translation (e.g. do not use Gregory Hays' _Meditations_).
- **Modern books:** explain ideas **in your own words**. At most **one** direct quote per
  pack, **under 15 words**. Do not mirror the book's sentences or reproduce its
  passages. Summaries of ideas, frameworks and stories in original wording are fine.
- Briefings: paraphrase news; never copy article text. At most one quote per source,
  under 15 words.

### Voice and craft

- **Every card opens with a hook** — tension, surprise, or a question. Not a title.
  Bad: "Gottman's Four Horsemen." Good: "Couples who divorce don't argue more. They argue _differently_."
- Plain, direct, warm. Talk to a capable adult man; no lecturing, no hustle-bro tone,
  no clichés ("in today's fast-paced world").
- One idea per card. Short paragraphs. `body` ~40–140 words; `deeper` for the rest.
- Make it usable: books should include at least one `challenge` and, for family /
  relationship books, at least one `conversation` card.

### Book deck structure (10–20 cards)

1. `hook` — why this book matters to you, in 2–3 sentences (`mixable: false`)
2. 6–14 × `idea` / `story` / `quote` / `fact` — the core ideas in the book's order
3. 1–2 × `challenge` / `conversation` / `reflection` — apply it
4. `recap` — the 3 things to remember (`mixable: false`)

### Weekly briefing structure (15–25 cards)

- Card 1 `hook`: "The week in 60 seconds" — 3–5 headline bullets.
- Sections: global economy & markets, central banks/rates/inflation, geopolitics,
  business & technology, one "why it matters to your money" card, one
  history/context card that explains a story from the week.
- Final card `recap`: 3 things to watch next week.
- `pillar: "world"` for most cards; the money-impact card may be `pillar: "money"`.

---

## 9b. Mentor content rules (AI-written pillar)

Theme: **"Things I would teach a human whom I want to succeed in life."**
Claude writes these lessons in its own voice, as a mentor who genuinely wants the reader
to win. They are original thinking, honestly labelled — never presented as coming from a
book or a person.

### Honesty
- No quotes, no "as Seneca said", no attributing ideas to real people or books.
  (Ideas can be widely known; just say them in your own words without attribution.)
- Facts must still be true. Do not invent studies, statistics, names or historical events.
  Prefer reasoning and plain observation over numbers. If a number is essential, use only a
  widely established one and state it generally.
- **Parables** (format `story`) are allowed and encouraged, but they must be clearly
  fictional: open with "A parable:" or "Imagine…", and never present them as real events.
- Stay within general life wisdom: no specific medical, legal, tax or investment advice,
  and no political or religious positions.

### Voice
- First person ("I") as Claude, speaking to "you". Warm, direct, honest and a little
  demanding, like a mentor who respects you too much to flatter you.
- Explain the *why* behind every piece of advice. Advice, not commandments. No preaching,
  no hustle-bro tone, no clichés.
- Admit trade-offs and limits ("this is hard", "this won't always work").
- Every card opens with a real hook, as in §9.

### Lesson structure (one pack per curriculum topic, 6–10 cards)
1. `hook`: why this lesson matters (`mixable: false`)
2. 3–6 × `idea` / `story` (parable) / `fact`: the lesson itself, one idea per card
3. 1–2 × `challenge` / `reflection` / `conversation`: put it into practice
4. `recap`: the 3 things to remember (`mixable: false`)

Pack fields: `type: "series"`, `origin: "ai"`, `pillar: "mentor"`, every card
`pillar: "mentor"`, no `author`/`year`, no `quote`, no `source`.
Summary line in the Library: a one-sentence promise of what the lesson gives you.

### Freshness
Before writing, read the existing Mentor packs. Don't repeat their ideas, hooks, parables or
examples. Each lesson should feel like a new letter, not a remix.

---

## 9c. Builder track rules (Mentor, AI-written, researched)

**Reader:** a developer who builds systems — databases, AWS, DevOps, APIs. Skills go stale
fast in the AI era; each week should leave him more capable at work.

### The week (one pack, 7 cards, Monday → Sunday, `releaseOn` = weekOf + 0…6)
| Day | Format | Card |
|---|---|---|
| Mon | `idea` | **Why it matters:** what the topic is, why it matters *now*, where it shows up in his work |
| Tue | `idea` | **How it works:** core concepts and the mental model |
| Wed | `howto` | **Hands-on:** a small concrete example; use `code` for a snippet, command or config |
| Thu | `idea` | **In the workplace:** how real teams use it; how it fits databases, AWS, DevOps, APIs |
| Fri | `fact` or `idea` | **Pitfalls:** security, cost, failure modes, what to watch for |
| Sat | `project` | **Weekend project:** a build brief using `project` |
| Sun | `recap` | **Recap & self-check:** 3 key points, 3 self-check questions (answers in `deeper`), next week's topic as a teaser |

Every card opens with a real hook. `body` is the short version; use `deeper` for detail.

### Accuracy (non-negotiable)
- Research every week. Fetch current **official** docs (AWS docs, vendor docs, RFCs, project
  READMEs/changelogs) and reputable engineering sources. Mon–Fri cards each carry
  `source.url` to a page you actually fetched, and the pack's `sources` lists all of them.
- Never state a version, limit, price, API name or default from memory. Confirm it in
  that week's sources, or leave it out. If a price matters, say "as of <month year>".
- Code must be correct, minimal and runnable as shown. Prefer Python, TypeScript, SQL,
  bash or Terraform. No secrets or keys; use least-privilege IAM and safe defaults.
- Honest about limits and hype. Say when *not* to use AI.
- Paraphrase docs in your own words; code snippets are original.

### The project
- Buildable in a weekend (roughly 4–8 hours) by one developer, using his stack where it
  fits (Postgres, AWS: Lambda, API Gateway, S3, DynamoDB, Bedrock, plus Docker, Terraform,
  GitHub Actions). It uses Mon–Fri directly.
- 3–10 concrete steps, clear "done when" criteria, optional stretch goals.
- Cost-aware: low cost or free tier, and include a `teardown` note for cloud resources.
- No real customer or personal data.

### Topic choice
- Take the first `queued` topic in `builder-topics.json`. Swap in a **timely** topic only
  if something genuinely important for working developers happened recently (a major
  release, protocol or service). Add it to the backlog with `timely: true` and use it.
- Roughly 70% AI-related, 30% core systems. Don't repeat a topic, and read the recent
  build packs to keep the weeks building on each other.

---

## 9d. Earn track rules (Mentor, AI-written, researched)

**Promise:** credible ways to earn side income with AI, with honest economics and steps the
reader can actually take this week. **Never** "proven money-makers" and never income promises.

**Reader:** lives in **Ghana**; ~2 h each weekday and ~10 h at the weekend; wants **side income**;
is a developer (databases, AWS, DevOps, APIs), though models need not be dev-only.

### The month (one model, 4 weekly packs, stages 1–4)
| Stage | Theme | Weekend sprint |
|---|---|---|
| 1 | Pick & validate: the model, who pays, economics, Ghana payment route, risks | Talk to ≥5 potential buyers or run a real demand test |
| 2 | Build the offer: scope, pricing, the AI workflow, quality control | Build the offer, a sample/demo and a one-page pitch |
| 3 | First customers: where buyers are, outreach, profiles/listings | Send ~20 targeted pitches or launch the listing |
| 4 | Deliver, price & decide: delivery, systems, repricing | Deliver or finish the test; Sunday = go/no-go `decision` |

Each week: Mon–Fri cards each with a `task` of at most ~2 h (`minutes` ≤ 150), Sat `project`
= weekend sprint (~10 h total, Sat+Sun), Sun `recap`. Every card opens with a real hook.

### Honesty (non-negotiable)
- Stage 1 card 0 carries `economics`: realistic startup cost, time to a *possible* first
  sale, how he gets paid from Ghana, the most common way this fails, who it suits, who it doesn't.
- No income promises or "you can make $X". Any earnings example is from a source you fetched,
  attributed and labelled **self-reported**. Prefer "what the price depends on" over figures.
- Say plainly that AI is the accelerator, not the business: the value is a real customer, a
  real problem and quality he stands behind.
- Saying "stop" is a valid outcome. The stage-4 `decision` gives honest, measurable criteria.

### Ghana-specific accuracy
- **Getting paid is checked every month.** Before recommending any route, verify on the
  provider's **official** pages, fetched that run, that it works for Ghana residents (signup,
  receiving, withdrawal) and what it costs. Sources conflict, e.g. on PayPal's status in Ghana,
  so never rely on blogs or memory for this. Routes to check include marketplace payouts
  (e.g. via Payoneer), multi-currency accounts, and Paystack for direct sales (note that
  Ghana-based Paystack merchants are settled in cedis). If a model's buyers can't pay him
  through a verified route, reject the model.
- Platform availability, fees, terms and AI-disclosure rules come from official pages fetched
  that run, cited with `source.url`, and listed in `sources`.
- Tax: say he should check registration and obligations with the Ghana Revenue Authority.
  No tax, legal or financial advice.
- Consider local buyers (Ghanaian businesses, Mobile Money via Paystack) as well as
  international ones.

### Hard exclusions
Fake reviews or testimonials; spam or mass unsolicited messaging; content farms; impersonation;
passing off AI work as human where disclosure is required; anything breaking platform terms;
"get rich" schemes, MLM, trading/crypto/betting signals; anything needing upfront fees to a
"program".

### Model choice
Continue the `in_progress` model at the next stage. When a model finishes stage 4, mark it
`done` and start the next `queued` model at stage 1. Skip models marked `skipped` (the reader
may mark a model `skipped` himself to drop it early; then start the next model at stage 1
the following week). A **timely** model may be added (`timely: true`) only for a genuinely new,
verified opportunity.

## 9e. Watch scripts (books, briefings, Life lessons)

A Watch is an animated, story-style retelling of a pack, about 5 minutes for a book. The
app animates it from a small JSON script, with no video and no audio. Not for standalone packs
and not for Builder/Earn.

### Grounding (non-negotiable)
- A Watch **retells the pack's own cards**. It adds **no** new facts, numbers, names, quotes or
  claims. If it isn't in the cards, it isn't in the Watch.
- Set `cardRef` on every scene that retells a specific card (always for `chart` and `number`).
- `number` values must appear verbatim in the cards (the validator checks this).
- Quotes: a Watch may reuse the deck's existing quote (modern books: the single ≤15-word quote;
  public-domain books: quotes from the PD text that already appear in the cards). It never adds
  new quotes. Life lessons have no quote scenes.
- Briefing charts use only numbers that appear in the briefing's cards, with the source in
  `sourceNote`.

### Shape
| Pack | Scenes | Total |
|---|---|---|
| Book | 15–30 | 180–420 s (~3–7 min, aim ~5) |
| Briefing | 8–20 | 90–240 s ("the week in ~2–3 minutes") |
| Life lesson | 6–14 | 60–200 s |

Start with `title` and end with `recap`. Follow the deck's order. Books: the big question →
each core idea → how to apply it (`action`) → `recap`. Briefings: the week in headlines →
one scene per major story (prefer `number`, `chart`, `timeline`, `compare`) → what to
watch → `recap`.

### Craft
- **One idea per scene.** Short phrases, not sentences copied from cards: rewrite them for the
  screen. Respect the max lengths.
- **Visual variety:** at least 5 different scene types in a book Watch, and never 3
  `statement` scenes in a row. Use `compare`, `flow`, `cycle` and `timeline` wherever the idea
  has that shape.
- **Durations follow reading time:** about 3 s plus 1 s per 12 words on screen, rounded. Lists
  and diagrams get extra time for their reveals.
- It must make sense with no sound and no prior reading.

---

## 10. Content pipeline (how scheduled tasks use this repo)

Scheduled Claude tasks clone this repo, read this file, and do one job per run.

**Library builder (2–3× per week)**

1. Pick the first `queued` item in `content/queue.json`; set it to `in_progress`.
2. Write `content/books/<id>.json` per §5 and §9. Run the verification pass.
3. Write the pack's `watch` per §9e (required for packs created on or after
   `WATCH_REQUIRED_FROM`).
4. Set the queue item to `done`. Run `npm ci && npm run validate`. Fix until it passes.
5. Branch `content/book-<id>`, commit `content: add book <title>`, push, open a PR
   titled `Book: <title> — <author>` with a short summary of the deck in the description.

**Weekly briefing (Sunday evening UTC)**

1. Research the past 7 days' economy and world news from reputable sources.
2. Write `content/briefings/<YYYY-wNN>.json` (ISO week). Verification pass.
3. Write the pack's `watch` per §9e (required for packs created on or after
   `WATCH_REQUIRED_FROM`).
4. `npm ci && npm run validate`. Commit `content: briefing <YYYY-wNN>` and push directly
   to `main` (so it deploys for Monday).

**Mentor lessons (weekly)**

1. Pick the first `queued` item in `content/mentor-curriculum.json` (skip ids with an open
   `content/mentor-<id>` PR); set it to `in_progress`.
2. Write `content/series/<id>.json` per §5 and §9b, following the item's `brief`.
3. Re-read as a skeptical editor: remove any attribution, quote, invented fact or preachiness.
4. Write the pack's `watch` per §9e (required for packs created on or after
   `WATCH_REQUIRED_FROM`).
5. Set the item to `done`. `npm ci && npm run validate && npm test`. Fix until green.
6. Branch `content/mentor-<id>`, commit `content: add mentor lesson <title>`, push, open a
   PR titled `Mentor: <title>`.

**Builder week (Saturday evening UTC, auto-publish)**
1. Target week = the ISO week starting next Monday (unless the run's instructions name a
   week). If `content/builds/build-<YYYY-wNN>.json` exists, stop.
2. Pick the topic per §9c; mark it `in_progress`, then `done`.
3. Research, write the 7-card pack per §9c, verification pass (re-check every fact,
   version and code snippet against sources).
4. `npm ci && npm run validate && npm test`; fix until green.
5. Commit `content: builder week <YYYY-wNN> — <topic>` and push directly to `main`.
   If validation can't pass, open a draft PR via the REST API instead.

**Earn week (Saturday evening, auto-publish)**
1. Target week = ISO week starting next Monday (unless the run names one). If
   `content/builds/earn-<YYYY-wNN>.json` exists, stop.
2. Find the latest earn pack. If its model is still `in_progress` and its stage < 4 → same
   model, stage+1. Otherwise (stage 4 done, or model `skipped`) → mark it `done` (if stage 4)
   and take the next `queued` model at stage 1 (set `in_progress`).
3. Research (official pages for platforms, payments and fees, fetched this run), write the
   7-card pack per §9d, verification pass.
4. `npm ci && npm run validate && npm test`; fix until green.
5. Commit `content: earn week <YYYY-wNN> — <model> (week n/4)` and push directly to `main`.
   If validation can't pass, open a draft PR via the REST API instead.

**Watch backfill (daily until done, auto-publish)**
1. Find packs that should have a Watch but don't: `book` packs, non-expired `briefing` packs,
   and `series` packs with `origin: "ai"`. Oldest `createdAt` first, books before lessons
   before briefings.
2. Take up to 3. For each, write `watch` per §9e from the pack's existing cards **only**.
   Do not change any card. Bump the pack `version` and set `updatedAt` to today.
3. `npm ci && npm run validate && npm test`; fix until green.
4. Commit `content: add watch to <ids>` and push directly to `main`. If nothing is left,
   report "all packs have watches" and change nothing.

**Rules for tasks:** never modify app code, schemas or workflows; only `content/`.
If validation can't be made to pass, open a PR (or issue) describing the problem instead
of pushing broken content. Never delete existing packs. GitHub GraphQL is not available in
Claude sessions, so use the REST API via `gh api` for PRs (e.g.
`gh api repos/NanaBoison-AI/keel/pulls`), not `gh pr list` / `gh pr create`.

---

## 11. CI and deployment

- `.github/workflows/ci.yml`: on push and PR → `npm ci`, `npm run lint`, `npm test`,
  `npm run build`.
- **Cloudflare Pages settings:** framework preset _None_ (or Vite), build command
  `npm run build`, output directory `dist`, env `NODE_VERSION=22`.
  Production branch `main`; PRs get preview deployments (useful for reviewing new books).
- Add `public/_redirects` with `/* /index.html 200` for SPA routing.
- A failed validation fails the build, so Cloudflare keeps serving the previous version.

---

## 12. Seed content (build with the app)

1. **`content/books/meditations.json`** — Marcus Aurelius, _Meditations_,
   `publicDomain: true`, `translation: "George Long (1862)"`, pillar `character`,
   16–18 cards following §9. Quotes must come from the Long translation.
2. **`content/standalone/<pillar>.json`** for all 9 pillars — 4–6 cards each, every
   card grounded in a real book from the queue below (put the book and chapter in
   `source.ref`, e.g. "Gottman, _The Seven Principles…_, Ch. 2"). Competence cards
   may be `howto` cards based on widely established practice (first aid basics
   following Red Cross guidance, etc.).
3. **No seeded briefing.** Do not invent news. The Journey screen shows a friendly empty
   state ("Your first weekly briefing arrives Sunday evening.").
4. **`content/queue.json`** pre-filled in this order (all `queued` except Meditations `done`):

| id                              | Title                                                      | Author                                | Year | Pillar     | PD                                         |
| ------------------------------- | ---------------------------------------------------------- | ------------------------------------- | ---- | ---------- | ------------------------------------------ |
| seven-principles-marriage       | The Seven Principles for Making Marriage Work              | John Gottman & Nan Silver             | 1999 | family     | no                                         |
| how-to-talk-so-kids-will-listen | How to Talk So Kids Will Listen & Listen So Kids Will Talk | Adele Faber & Elaine Mazlish          | 1980 | family     | no                                         |
| mans-search-for-meaning         | Man's Search for Meaning                                   | Viktor Frankl                         | 1946 | psychology | no                                         |
| psychology-of-money             | The Psychology of Money                                    | Morgan Housel                         | 2020 | money      | no                                         |
| thinking-fast-and-slow          | Thinking, Fast and Slow                                    | Daniel Kahneman                       | 2011 | mind       | no                                         |
| letters-from-a-stoic            | Letters from a Stoic (Moral Letters to Lucilius)           | Seneca                                | 65   | character  | yes (Richard Mott Gummere trans., 1917–25) |
| whole-brain-child               | The Whole-Brain Child                                      | Daniel Siegel & Tina Payne Bryson     | 2011 | family     | no                                         |
| deep-work                       | Deep Work                                                  | Cal Newport                           | 2016 | work       | no                                         |
| richest-man-in-babylon          | The Richest Man in Babylon                                 | George S. Clason                      | 1926 | money      | yes                                        |
| nonviolent-communication        | Nonviolent Communication                                   | Marshall Rosenberg                    | 1999 | family     | no                                         |
| as-a-man-thinketh               | As a Man Thinketh                                          | James Allen                           | 1903 | character  | yes                                        |
| influence                       | Influence: The Psychology of Persuasion                    | Robert Cialdini                       | 1984 | mind       | no                                         |
| how-to-win-friends              | How to Win Friends and Influence People                    | Dale Carnegie                         | 1936 | family     | no                                         |
| atomic-habits                   | Atomic Habits                                              | James Clear                           | 2018 | work       | no                                         |
| outlive                         | Outlive                                                    | Peter Attia                           | 2023 | body       | no                                         |
| courage-to-be-disliked          | The Courage to Be Disliked                                 | Ichiro Kishimi & Fumitake Koga        | 2013 | psychology | no                                         |
| extreme-ownership               | Extreme Ownership                                          | Jocko Willink & Leif Babin            | 2015 | character  | no                                         |
| intelligent-investor            | The Intelligent Investor                                   | Benjamin Graham                       | 1949 | money      | no                                         |
| never-split-the-difference      | Never Split the Difference                                 | Chris Voss                            | 2016 | work       | no                                         |
| wealth-of-nations               | The Wealth of Nations                                      | Adam Smith                            | 1776 | world      | yes                                        |
| effective-executive             | The Effective Executive                                    | Peter Drucker                         | 1967 | work       | no                                         |
| poor-charlies-almanack          | Poor Charlie's Almanack                                    | Charles T. Munger (ed. Peter Kaufman) | 2005 | mind       | no                                         |
| guns-germs-and-steel            | Guns, Germs, and Steel                                     | Jared Diamond                         | 1997 | world      | no                                         |
| spark                           | Spark                                                      | John Ratey                            | 2008 | body       | no                                         |
| salt-fat-acid-heat              | Salt, Fat, Acid, Heat                                      | Samin Nosrat                          | 2017 | competence | no                                         |
| enchiridion                     | Enchiridion                                                | Epictetus                             | 125  | character  | yes (Elizabeth Carter trans., 1758)        |
| art-of-war                      | The Art of War                                             | Sun Tzu                               | -500 | mind       | yes (Lionel Giles trans., 1910)            |
| autobiography-of-franklin       | The Autobiography of Benjamin Franklin                     | Benjamin Franklin                     | 1791 | character  | yes                                        |

---

## 13. Build milestones (do them in order; each ends green: lint + test + build)

1. **Scaffold** — Vite + React + TS + Tailwind + ESLint/Prettier + Vitest, `.nvmrc`,
   CI workflow, `_redirects`, `docs/DECISIONS.md`.
2. **Schema + validator + index builder** — `schema/content.ts`, `scripts/*`, tests for
   every cross-file rule (include failing fixtures).
3. **Seed content** — Meditations, standalone cards for all pillars, queue (§12).
4. **Card + stack UI** — reading-quality card, gestures with button equivalents,
   expand, save, less-like-this with undo, reduced motion.
5. **Local data** — Dexie schema, progress, seen, saves with snapshots, feedback, settings.
6. **Today** — mix algorithm (unit-tested: determinism, weights, constraints, empty pools),
   daily stack, "done for today" screen.
7. **Journey + Library + Notebook + Settings** — including weights UI, backup/restore.
8. **PWA + offline** — manifest, icons, service worker, content sync, update toast,
   persistent storage. Verify in airplane mode after first load.
9. **Polish pass** — safe areas, dark mode, typography, empty states, Lighthouse PWA and
   accessibility ≥ 90, test on a real phone (iOS Safari + Android Chrome).

## 14. Definition of done

- Installs to the home screen on iOS and Android and opens full-screen.
- Works fully offline after the first load.
- A new JSON pack pushed to `main` appears in the app after the next deploy without
  any code change.
- Invalid content fails CI and the Cloudflare build, never reaching users.
- No network requests except to the app's own origin.
