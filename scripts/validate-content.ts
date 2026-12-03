import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PACK_FOLDERS } from "../schema/content";
import {
  validateBuilderTopics,
  validateEarnModels,
  validateCurriculum,
  validatePacks,
  validateQueue,
  formatProblem,
  type LoadedPack,
  type Problem,
} from "./validate-lib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "content");

export function loadPacks(): { files: LoadedPack[]; problems: Problem[] } {
  const files: LoadedPack[] = [];
  const problems: Problem[] = [];
  for (const folder of Object.values(PACK_FOLDERS)) {
    const dir = join(root, folder);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      const file = `${folder}/${name}`;
      try {
        files.push({ file, folder, raw: JSON.parse(readFileSync(join(dir, name), "utf8")) });
      } catch (e) {
        problems.push({ file, rule: `invalid JSON: ${(e as Error).message}` });
      }
    }
  }
  return { files, problems };
}

function main() {
  const { files, problems } = loadPacks();

  // Builder topics are needed to check each build pack's topicId.
  const topicsPath = join(root, "builder-topics.json");
  let topicsRaw: unknown;
  let topicIds: Set<string> | undefined;
  if (existsSync(topicsPath)) {
    try {
      topicsRaw = JSON.parse(readFileSync(topicsPath, "utf8"));
      if (Array.isArray(topicsRaw)) {
        topicIds = new Set(topicsRaw.map((t: { id?: unknown }) => String(t?.id)));
      }
    } catch (e) {
      problems.push({ file: "builder-topics.json", rule: `invalid JSON: ${(e as Error).message}` });
    }
  }

  // Earn models are needed to check each earn pack's modelId.
  const modelsPath = join(root, "earn-models.json");
  let modelsRaw: unknown;
  let modelIds: Set<string> | undefined;
  if (existsSync(modelsPath)) {
    try {
      modelsRaw = JSON.parse(readFileSync(modelsPath, "utf8"));
      if (Array.isArray(modelsRaw)) {
        modelIds = new Set(modelsRaw.map((m: { id?: unknown }) => String(m?.id)));
      }
    } catch (e) {
      problems.push({ file: "earn-models.json", rule: `invalid JSON: ${(e as Error).message}` });
    }
  }

  const result = validatePacks(files, { topicIds, modelIds });
  problems.push(...result.problems);
  if (topicsRaw !== undefined) problems.push(...validateBuilderTopics(topicsRaw, result.packs));
  if (modelsRaw !== undefined) problems.push(...validateEarnModels(modelsRaw, result.packs));

  const queuePath = join(root, "queue.json");
  if (existsSync(queuePath)) {
    try {
      problems.push(
        ...validateQueue(
          JSON.parse(readFileSync(queuePath, "utf8")),
          new Set(result.packs.map((p) => p.id)),
        ),
      );
    } catch (e) {
      problems.push({ file: "queue.json", rule: `invalid JSON: ${(e as Error).message}` });
    }
  }

  const curriculumPath = join(root, "mentor-curriculum.json");
  if (existsSync(curriculumPath)) {
    try {
      problems.push(
        ...validateCurriculum(JSON.parse(readFileSync(curriculumPath, "utf8")), result.packs),
      );
    } catch (e) {
      problems.push({
        file: "mentor-curriculum.json",
        rule: `invalid JSON: ${(e as Error).message}`,
      });
    }
  }

  if (problems.length) {
    console.error(
      `Content validation failed (${problems.length} problem${problems.length > 1 ? "s" : ""}):`,
    );
    for (const p of problems) console.error(`  ✗ ${formatProblem(p)}`);
    process.exit(1);
  }
  console.log(
    `Content OK: ${result.packs.length} pack(s), ${result.packs.reduce((n, p) => n + p.cards.length, 0)} card(s).`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
