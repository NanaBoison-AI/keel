import { beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import { KeelDB } from "../src/lib/db";
import { exportBackup, importBackup } from "../src/lib/backup";
import type { Pack, Watch } from "../schema/content";
import {
  formatCount,
  initialPlayer,
  isPlaying,
  parseCountable,
  playableWatch,
  playerReducer,
  resumeIndex,
  revealCount,
  sceneStarts,
  sceneText,
  watchMinutes,
  watchSeconds,
} from "../src/lib/watch";
import { WORST_CASE_SCENES } from "../src/lib/watchSamples";

const w = (durations: number[], version = 1): Watch => ({
  version,
  scenes: durations.map((d, i) => ({ id: `s${i}`, type: "statement", duration: d, text: "x" })),
});

describe("duration maths", () => {
  it("sums durations and rounds to whole minutes (at least 1)", () => {
    expect(watchSeconds(w([6, 10, 14]))).toBe(30);
    expect(watchMinutes(w([6, 10, 14]))).toBe(1);
    expect(watchMinutes(w(Array(20).fill(15)))).toBe(5);
    expect(watchMinutes(w(Array(20).fill(16)))).toBe(5); // 320 s → 5.3
    expect(watchMinutes(w(Array(20).fill(17)))).toBe(6); // 340 s → 5.7
  });
  it("scene start times", () => expect(sceneStarts(w([6, 10, 14]))).toEqual([0, 6, 16]));
  it("reveals items evenly over the first three quarters of a scene", () => {
    expect(revealCount(0, 4, 12)).toBe(0);
    expect(revealCount(0.5, 4, 12)).toBe(1);
    expect(revealCount(9.5, 4, 12)).toBe(4);
    expect(revealCount(Infinity, 4, 12)).toBe(4);
    const times = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => revealCount(t, 4, 12));
    expect(times).toEqual([...times].sort((a, b) => a - b)); // never goes backwards
  });
  it("counts up numbers it can parse and keeps their format", () => {
    const c = parseCountable("1,234,567.50 tonnes")!;
    expect(formatCount(c, 1)).toBe("1,234,567.50 tonnes");
    expect(formatCount(c, 0)).toBe("0.00 tonnes");
    expect(formatCount(parseCountable("23 per cent")!, 0.5)).toBe("12 per cent");
    expect(formatCount(parseCountable("$4.5bn")!, 1)).toBe("$4.5bn");
    expect(parseCountable("Ten thousand years")).toBeNull();
    expect(parseCountable("Book 2")).toBeNull();
  });
});

describe("resume", () => {
  const watch = w([5, 5, 5, 5], 2);
  it("starts at 0 with no saved position", () => expect(resumeIndex(undefined, watch)).toBe(0));
  it("resumes at the saved scene", () =>
    expect(resumeIndex({ packId: "p", sceneIndex: 2, watchVersion: 2 }, watch)).toBe(2));
  it("restarts when the Watch changed (new version)", () =>
    expect(resumeIndex({ packId: "p", sceneIndex: 2, watchVersion: 1 }, watch)).toBe(0));
  it("restarts after watching to the end", () =>
    expect(resumeIndex({ packId: "p", sceneIndex: 3, watchVersion: 2, watchedAt: 1 }, watch)).toBe(
      0,
    ));
  it("clamps a position past the end (the Watch got shorter in place)", () =>
    expect(resumeIndex({ packId: "p", sceneIndex: 9, watchVersion: 2 }, watch)).toBe(3));
});

describe("player state", () => {
  const reduce = playerReducer([5, 5, 5]);
  const run = (...actions: Parameters<typeof reduce>[1][]) =>
    actions.reduce(reduce, initialPlayer(0));

  it("auto-advances when a scene's time is up, and ends on the last", () => {
    let s = run({ type: "tick", ms: 4900 });
    expect(s.index).toBe(0);
    s = reduce(s, { type: "tick", ms: 200 });
    expect(s).toMatchObject({ index: 1, elapsed: 0 });
    s = run({ type: "next" }, { type: "next" }, { type: "tick", ms: 5000 });
    expect(s).toMatchObject({ index: 2, ended: true });
    expect(isPlaying(s)).toBe(false);
  });
  it("next and prev; prev restarts the scene when well into it", () => {
    expect(run({ type: "next" }).index).toBe(1);
    expect(run({ type: "next" }, { type: "prev" }).index).toBe(0);
    const into = run({ type: "next" }, { type: "tick", ms: 3000 }, { type: "prev" });
    expect(into).toMatchObject({ index: 1, elapsed: 0 });
    expect(run({ type: "prev" }).index).toBe(0);
  });
  it("next on the last scene ends; prev from the end goes back to it", () => {
    const end = run({ type: "goto", index: 2 }, { type: "next" });
    expect(end.ended).toBe(true);
    expect(reduce(end, { type: "next" })).toBe(end);
    expect(reduce(end, { type: "prev" })).toMatchObject({ index: 2, ended: false });
  });
  it("pause stops the clock; resume restarts it", () => {
    const p = run({ type: "tick", ms: 1000 }, { type: "pause" });
    expect(isPlaying(p)).toBe(false);
    expect(reduce(p, { type: "tick", ms: 9000 })).toBe(p);
    const r = reduce(p, { type: "resume" });
    expect(r).toMatchObject({ paused: false, elapsed: 1000 });
  });
  it("press and hold pauses until released, without the paused overlay", () => {
    const h = run({ type: "tick", ms: 1000 }, { type: "hold" });
    expect(h).toMatchObject({ held: true, paused: false });
    expect(reduce(h, { type: "tick", ms: 9000 })).toBe(h);
    expect(isPlaying(reduce(h, { type: "release" }))).toBe(true);
  });
  it("toggle at the end watches again from the start", () => {
    const end = run({ type: "goto", index: 2 }, { type: "next" });
    expect(reduce(end, { type: "toggle" })).toEqual(initialPlayer(0));
  });
});

describe("scene text for screen readers", () => {
  it("every scene type has its words", () => {
    for (const s of WORST_CASE_SCENES) {
      const text = sceneText(s);
      expect(text.length, s.id).toBeGreaterThan(20);
    }
    const recap = WORST_CASE_SCENES.find((s) => s.type === "recap")!;
    expect(sceneText(recap)).toMatch(/^Recap: 1\. .* 2\. .* 3\. /);
  });
});

describe("which packs play", () => {
  const base = { watch: w([5, 5]) } as unknown as Pack;
  it("books, briefings and Life lessons only", () => {
    expect(playableWatch({ ...base, type: "book", origin: "source" })).toBeDefined();
    expect(playableWatch({ ...base, type: "briefing", origin: "source" })).toBeDefined();
    expect(playableWatch({ ...base, type: "series", origin: "ai" })).toBeDefined();
    expect(playableWatch({ ...base, type: "series", origin: "source" })).toBeUndefined();
    expect(playableWatch({ ...base, type: "standalone", origin: "source" })).toBeUndefined();
    expect(playableWatch({ ...base, type: "build", origin: "ai" })).toBeUndefined();
    expect(playableWatch(undefined)).toBeUndefined();
  });
});

describe("watchProgress table", () => {
  let d: KeelDB;
  beforeEach(async () => {
    d = new KeelDB(`watch-${Math.random()}`);
    await d.open();
  });

  it("is in backups and restored", async () => {
    await d.watchProgress.put({ packId: "meditations", sceneIndex: 4, watchVersion: 1 });
    const { json } = await exportBackup(d);
    expect(JSON.parse(json).watchProgress).toEqual([
      { packId: "meditations", sceneIndex: 4, watchVersion: 1 },
    ]);
    const d2 = new KeelDB(`watch-${Math.random()}`);
    await importBackup(json, d2);
    expect(await d2.watchProgress.get("meditations")).toMatchObject({ sceneIndex: 4 });
  });
  it("older backups without watchProgress still restore (and clear positions)", async () => {
    const { json } = await exportBackup(d);
    const old = JSON.parse(json);
    delete old.watchProgress;
    const d2 = new KeelDB(`watch-${Math.random()}`);
    await d2.watchProgress.put({ packId: "x", sceneIndex: 1, watchVersion: 1 });
    await importBackup(JSON.stringify(old), d2);
    expect(await d2.watchProgress.count()).toBe(0);
  });
  it("upgrading a v2 database keeps its data and adds the table", async () => {
    const name = `upgrade-${Math.random()}`;
    const v2 = new Dexie(name);
    v2.version(1).stores({
      packs: "id, version",
      progress: "packId",
      seen: "cardId, seenAt",
      saves: "cardId, packId, savedAt",
      feedback: "++id, cardId, pillar, signal, at",
      daily: "date",
      settings: "key",
    });
    v2.version(2).stores({ projectChecks: "cardId" });
    await v2.open();
    await v2.table("projectChecks").put({ cardId: "c", checkedSteps: [1] });
    v2.close();
    const v3 = new KeelDB(name);
    await v3.open();
    expect(v3.verno).toBe(3);
    expect(await v3.projectChecks.get("c")).toEqual({ cardId: "c", checkedSteps: [1] });
    await v3.watchProgress.put({ packId: "p", sceneIndex: 0, watchVersion: 1 });
    expect(await v3.watchProgress.count()).toBe(1);
  });
});
