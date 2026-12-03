import { describe, it, expect, beforeEach } from "vitest";
import {
  KeelDB,
  resolveSettings,
  toggleSave,
  markSeen,
  recentlySeenIds,
  saveProgress,
  setSetting,
  getAllSettings,
  addFeedback,
  undoLess,
  SEEN_WINDOW_MS,
} from "../src/lib/db";
import { exportBackup, importBackup, parseBackup } from "../src/lib/backup";
import { syncContent, describeSync } from "../src/lib/content";
import type { Pack } from "../schema/content";

const pack: Pack = {
  schemaVersion: 1,
  id: "p",
  type: "standalone",
  title: "P Title",
  pillar: "mind",
  origin: "source",
  publicDomain: false,
  summary: "s",
  estMinutes: 1,
  version: 1,
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  cards: [
    {
      id: "p-01",
      pillar: "mind",
      format: "idea",
      hook: "A hook long enough",
      body: "Body long enough to pass the schema.",
      mixable: true,
      version: 1,
    },
  ],
};

let d: KeelDB;
beforeEach(async () => {
  d = new KeelDB(`test-${Math.random()}`);
  await d.open();
});

describe("personal data", () => {
  it("saves with a snapshot and toggles off", async () => {
    expect(await toggleSave(pack.cards[0], pack, d)).toBe(true);
    const row = await d.saves.get("p-01");
    expect(row?.snapshot.packTitle).toBe("P Title");
    expect(row?.snapshot.hook).toBe("A hook long enough");
    expect(await toggleSave(pack.cards[0], pack, d)).toBe(false);
    expect(await d.saves.count()).toBe(0);
  });
  it("only counts seen cards inside 90 days", async () => {
    const now = Date.now();
    await markSeen("old", d, now - SEEN_WINDOW_MS - 1000);
    await markSeen("new", d, now);
    expect(await recentlySeenIds(d, now)).toEqual(["new"]);
  });
  it("progress never goes backwards and records completion", async () => {
    await saveProgress("p", 5, 10, d);
    await saveProgress("p", 2, 10, d);
    expect((await d.progress.get("p"))?.cardIndex).toBe(5);
    await saveProgress("p", 9, 10, d);
    expect((await d.progress.get("p"))?.completedAt).toBeTypeOf("number");
  });
  it("settings default and store weights independently", async () => {
    expect((await getAllSettings(d)).stackSize).toBe(12);
    await setSetting(
      "weights",
      {
        family: 50,
        mind: 50,
        psychology: 0,
        character: 0,
        money: 0,
        world: 0,
        work: 0,
        body: 0,
        competence: 0,
        mentor: 0,
      },
      d,
    );
    const w = (await getAllSettings(d)).weights;
    expect(w.family).toBe(50);
    expect(w.competence).toBe(0);
  });
  it("undo removes only 'less' feedback for the card", async () => {
    await addFeedback("p-01", "mind", "less", d);
    await addFeedback("p-01", "mind", "save", d);
    await undoLess("p-01", d);
    expect((await d.feedback.toArray()).map((f) => f.signal)).toEqual(["save"]);
  });
});

describe("backup", () => {
  it("round-trips and does not include packs", async () => {
    await toggleSave(pack.cards[0], pack, d);
    await d.packs.put({ id: "p", version: 1, json: pack });
    await markSeen("p-01", d);
    const { filename, json } = await exportBackup(d, new Date("2026-11-13T10:00:00Z"));
    expect(filename).toBe("keel-backup-2026-11-13.json");
    expect(JSON.parse(json).packs).toBeUndefined();
    const d2 = new KeelDB(`test-${Math.random()}`);
    await importBackup(json, d2);
    expect(await d2.saves.count()).toBe(1);
    expect(await d2.seen.count()).toBe(1);
  });
  it("replaces existing data on import", async () => {
    const { json } = await exportBackup(d);
    await markSeen("later", d);
    await importBackup(json, d);
    expect(await d.seen.count()).toBe(0);
  });
  it("rejects invalid files", () => {
    expect(() => parseBackup("nope")).toThrow();
    expect(() => parseBackup('{"app":"other"}')).toThrow();
  });
});

describe("syncContent", () => {
  const index = {
    generatedAt: "x",
    packs: [
      {
        id: "p",
        type: "standalone",
        title: "P",
        pillar: "mind",
        version: 1,
        path: "/content/standalone/p.json",
        cardCount: 1,
        estMinutes: 1,
      },
    ],
  };
  const fetcher =
    (p: Pack, idx = index) =>
    async (url: string) =>
      ({ ok: true, json: async () => (url.endsWith("index.json") ? idx : p) }) as Response;

  it("downloads new packs, then skips unchanged, then updates newer versions", async () => {
    const r1 = await syncContent(d, fetcher(pack));
    expect(r1).toMatchObject({ ok: true, added: 1, updated: 0 });
    expect(describeSync(r1)).toBe("Updated: 1 new deck");
    const r2 = await syncContent(d, fetcher(pack));
    expect(r2).toMatchObject({ added: 0, updated: 0 });
    expect(describeSync(r2)).toBeNull();
    const v2 = { ...pack, version: 2 };
    const r3 = await syncContent(
      d,
      fetcher(v2, { ...index, packs: [{ ...index.packs[0], version: 2 }] }),
    );
    expect(r3.updated).toBe(1);
    expect((await d.packs.get("p"))?.version).toBe(2);
  });
  it("fails quietly when offline", async () => {
    const r = await syncContent(d, async () => {
      throw new Error("offline");
    });
    expect(r.ok).toBe(false);
  });
});

describe("settings migration", () => {
  it("fills the new Mentor weight for installs saved before it existed", async () => {
    const old = {
      family: 25,
      mind: 10,
      psychology: 10,
      character: 10,
      money: 10,
      world: 10,
      work: 10,
      body: 8,
      competence: 7,
    };
    await d.settings.put({ key: "weights", value: old });
    const w = (await getAllSettings(d)).weights;
    expect(w.mentor).toBeGreaterThan(0);
    expect(Object.values(w).reduce((a, b) => a + b, 0)).toBe(100);
    expect(w.family).toBeGreaterThan(w.mind);
    expect(resolveSettings([]).weights.mentor).toBe(10);
  });
});

describe("Builder project checklists", () => {
  it("toggles steps and keeps them sorted", async () => {
    const { toggleProjectStep } = await import("../src/lib/db");
    expect(await toggleProjectStep("build-2026-w49-06", 2, d)).toEqual([2]);
    expect(await toggleProjectStep("build-2026-w49-06", 0, d)).toEqual([0, 2]);
    expect(await toggleProjectStep("build-2026-w49-06", 2, d)).toEqual([0]);
  });
  it("are included in backup and restored", async () => {
    await d.projectChecks.put({ cardId: "build-2026-w49-06", checkedSteps: [0, 1, 3] });
    const { json } = await exportBackup(d);
    expect(JSON.parse(json).projectChecks).toEqual([
      { cardId: "build-2026-w49-06", checkedSteps: [0, 1, 3] },
    ]);
    const d2 = new KeelDB(`test-${Math.random()}`);
    await importBackup(json, d2);
    expect(await d2.projectChecks.get("build-2026-w49-06")).toEqual({
      cardId: "build-2026-w49-06",
      checkedSteps: [0, 1, 3],
    });
  });
  it("older backups without projectChecks still restore (and clear any checks)", async () => {
    await d.projectChecks.put({ cardId: "x", checkedSteps: [1] });
    const { json } = await exportBackup(d);
    const old = JSON.parse(json);
    delete old.projectChecks;
    const d2 = new KeelDB(`test-${Math.random()}`);
    await d2.projectChecks.put({ cardId: "y", checkedSteps: [2] });
    await importBackup(JSON.stringify(old), d2);
    expect(await d2.projectChecks.count()).toBe(0);
    expect(await d2.saves.count()).toBe(await d.saves.count());
  });
  it("upgrading a v1 database keeps existing data and adds the new table", async () => {
    const Dexie = (await import("dexie")).default;
    const name = `upgrade-${Math.random()}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({
      packs: "id, version",
      progress: "packId",
      seen: "cardId, seenAt",
      saves: "cardId, packId, savedAt",
      feedback: "++id, cardId, pillar, signal, at",
      daily: "date",
      settings: "key",
    });
    await v1.open();
    await v1.table("seen").put({ cardId: "old-card", seenAt: 1 });
    v1.close();
    const v2 = new KeelDB(name);
    await v2.open();
    expect(v2.verno).toBe(3);
    expect(await v2.seen.get("old-card")).toEqual({ cardId: "old-card", seenAt: 1 });
    await v2.projectChecks.put({ cardId: "p", checkedSteps: [0] });
    expect(await v2.projectChecks.count()).toBe(1);
  });
  it("the Builder track setting defaults to on", async () => {
    expect((await getAllSettings(d)).builderTrack).toBe(true);
  });
});
