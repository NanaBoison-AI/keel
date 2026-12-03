import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { App } from "../src/app/App";
import { db } from "../src/lib/db";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as never;
});

it("renders the shell and an empty state before content arrives", async () => {
  await db.delete();
  await db.open();
  globalThis.fetch = (() => Promise.reject(new Error("offline"))) as typeof fetch;
  render(<App />);
  expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText(/Getting your reading ready/)).toBeInTheDocument());
});

it("done screen offers a way back to the last card", async () => {
  const { DoneScreen } = await import("../src/app/Today");
  const { MemoryRouter } = await import("react-router");
  const { fireEvent } = await import("@testing-library/react");
  let back = 0;
  render(
    <MemoryRouter>
      <DoneScreen onBack={() => back++} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Back to the last card" }));
  expect(back).toBe(1);
});

it("Today: the done screen lets you go back to the last card", async () => {
  const { Today } = await import("../src/app/Today");
  const { ToastProvider } = await import("../src/components/Toast");
  const { MemoryRouter } = await import("react-router");
  const { localDate } = await import("../src/lib/hooks");
  const { fireEvent } = await import("@testing-library/react");
  await db.delete();
  await db.open();
  const card = (n: number) => ({
    id: `bk-0${n}`,
    pillar: "mind" as const,
    format: "idea" as const,
    hook: `Hook number ${n} here`,
    body: "A body that is comfortably long enough.",
    mixable: true,
    version: 1,
  });
  const pack = {
    schemaVersion: 1 as const,
    id: "bk",
    type: "standalone" as const,
    title: "BK",
    pillar: "mind" as const,
    origin: "source" as const,
    publicDomain: false,
    summary: "s",
    estMinutes: 1,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    cards: [card(1), card(2)],
  };
  await db.packs.put({ id: "bk", version: 1, json: pack });
  await db.daily.put({
    date: localDate(),
    cardIds: ["bk-01", "bk-02"],
    packIds: ["bk", "bk"],
    position: 2,
  });
  render(
    <ToastProvider>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </ToastProvider>,
  );
  await waitFor(() => expect(screen.getByText("You're done for today.")).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Back to the last card" }));
  await waitFor(() => expect(screen.getByText("Hook number 2 here")).toBeInTheDocument());
});

it("Deck (Journey): shows the stepper instead of a 'Card N of M' count", async () => {
  const { Deck } = await import("../src/app/Deck");
  const { ToastProvider } = await import("../src/components/Toast");
  const { MemoryRouter, Routes, Route } = await import("react-router");
  await db.delete();
  await db.open();
  const cards = [1, 2, 3, 4, 5].map((n) => ({
    id: `dk-0${n}`,
    pillar: "mind" as const,
    format: "idea" as const,
    hook: `Deck hook number ${n} here`,
    body: "A body that is comfortably long enough.",
    mixable: true,
    version: 1,
  }));
  await db.packs.put({
    id: "dk",
    version: 1,
    json: {
      schemaVersion: 1 as const,
      id: "dk",
      type: "series" as const,
      title: "Deck Title",
      pillar: "mind" as const,
      origin: "source" as const,
      publicDomain: false,
      summary: "s",
      estMinutes: 1,
      version: 1,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
      cards,
    },
  });
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/deck/dk"]}>
        <Routes>
          <Route path="/deck/:packId" element={<Deck />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
  await waitFor(() => expect(screen.getByText("Deck hook number 1 here")).toBeInTheDocument());
  expect(screen.queryByText(/^Card \d+ of \d+$/)).not.toBeInTheDocument();
  const stepper = screen.getByRole("progressbar");
  expect(stepper).toHaveAttribute("aria-valuemax", "5");
  expect(stepper).toHaveAttribute("aria-valuenow", "1");
  expect(screen.getByRole("link", { name: "← Deck Title" })).toBeInTheDocument();
});

it("Dots: one dot per card, and long decks use compact dots", async () => {
  const { Dots } = await import("../src/app/Progress");
  const { container, rerender } = render(<Dots total={5} index={2} />);
  expect(container.querySelectorAll("span")).toHaveLength(5);
  expect(container.querySelector(".w-5")).not.toBeNull();
  rerender(<Dots total={25} index={0} />);
  expect(container.querySelectorAll("span")).toHaveLength(25);
  expect(container.querySelector(".w-4")).not.toBeNull();
  expect(container.querySelector(".w-5")).toBeNull();
});

describe("Today: the Builder card", async () => {
  const { Today } = await import("../src/app/Today");
  const { ToastProvider } = await import("../src/components/Toast");
  const { MemoryRouter } = await import("react-router");
  const { localDate } = await import("../src/lib/hooks");
  const { addDays, mondayOf } = await import("../src/lib/dates");
  const today = localDate();
  const monday = mondayOf(today);
  const todayIndex = Math.round((Date.parse(today) - Date.parse(monday)) / 864e5);

  const normal = {
    schemaVersion: 1 as const,
    id: "fam",
    type: "standalone" as const,
    title: "Fam",
    pillar: "family" as const,
    origin: "source" as const,
    publicDomain: false,
    summary: "s",
    estMinutes: 3,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    cards: (["idea", "story", "fact", "challenge", "reflection"] as const).map((format, i) => ({
      id: `fam-0${i + 1}`,
      pillar: "family" as const,
      format,
      hook: `Normal hook number ${i + 1}`,
      body: "A body that is comfortably long enough.",
      mixable: true,
      version: 1,
    })),
  };
  const build = {
    schemaVersion: 1 as const,
    id: "build-2099-w01",
    type: "build" as const,
    title: "LLM APIs in practice",
    pillar: "mentor" as const,
    origin: "ai" as const,
    publicDomain: false,
    summary: "s",
    estMinutes: 6,
    version: 1,
    createdAt: monday,
    updatedAt: monday,
    weekOf: monday,
    topicId: "llm-apis-in-practice",
    cards: Array.from({ length: 7 }, (_, i) => ({
      id: `build-2099-w01-0${i + 1}`,
      pillar: "mentor" as const,
      format: "idea" as const,
      hook: `Builder hook for day ${i + 1}`,
      body: "A body that is comfortably long enough.",
      mixable: false,
      version: 1,
      releaseOn: addDays(monday, i),
      source: { url: `https://docs.example.com/${i}` },
    })),
  };
  const builderHook = `Builder hook for day ${todayIndex + 1}`;
  const renderToday = () =>
    render(
      <ToastProvider>
        <MemoryRouter>
          <Today />
        </MemoryRouter>
      </ToastProvider>,
    );
  const reset = async () => {
    cleanup();
    await new Promise((r) => setTimeout(r, 20)); // let the previous screen's async writes settle
    await Promise.all(db.tables.map((t) => t.clear()));
  };

  it("is pinned as the first card, on top of the normal stack (stack + 1)", async () => {
    await reset();
    await db.packs.bulkPut([
      { id: "fam", version: 1, json: normal },
      { id: build.id, version: 1, json: build },
    ]);
    renderToday();
    expect(await screen.findByText(builderHook)).toBeInTheDocument();
    const stepper = screen.getByRole("progressbar");
    expect(stepper).toHaveAttribute("aria-valuemax", "6"); // 5 normal cards + 1 Builder card
    expect(stepper).toHaveAttribute("aria-valuenow", "1");
    expect(
      screen.getByText(/Builder · LLM APIs in practice · Day \d of 7 · Written by Claude/),
    ).toBeInTheDocument();
    const row = await db.daily.get(today);
    expect(row?.cardIds[0]).toBe(build.cards[todayIndex].id);
    // future days never appear
    for (let i = todayIndex + 1; i < 7; i++)
      expect(screen.queryByText(`Builder hook for day ${i + 1}`)).toBeNull();
  });

  it("late sync: inserted at the reader's position as the next card, never duplicated", async () => {
    await reset();
    await db.packs.put({ id: "fam", version: 1, json: normal });
    await db.daily.put({
      date: today,
      cardIds: ["fam-01", "fam-02", "fam-03"],
      packIds: ["fam", "fam", "fam"],
      position: 2,
    });
    renderToday();
    expect(await screen.findByText("Normal hook number 3")).toBeInTheDocument();

    await db.packs.put({ id: build.id, version: 1, json: build }); // the build pack arrives
    expect(await screen.findByText(builderHook)).toBeInTheDocument();
    await waitFor(async () => {
      const row = await db.daily.get(today);
      expect(row?.cardIds).toEqual(["fam-01", "fam-02", build.cards[todayIndex].id, "fam-03"]);
      expect(row?.position).toBe(2);
    });
    await db.packs.put({ id: build.id, version: 2, json: { ...build, version: 2 } }); // another sync
    await new Promise((r) => setTimeout(r, 50));
    const row = await db.daily.get(today);
    expect(row?.cardIds.filter((id) => id === build.cards[todayIndex].id)).toHaveLength(1);
  });

  it("no pinned card when the Builder track is switched off", async () => {
    await reset();
    await db.packs.bulkPut([
      { id: "fam", version: 1, json: normal },
      { id: build.id, version: 1, json: build },
    ]);
    await db.settings.put({ key: "builderTrack", value: false });
    renderToday();
    await waitFor(() =>
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "5"),
    );
    expect(screen.queryByText(builderHook)).toBeNull();
  });
});

describe("Today: Builder and Earn cards together", async () => {
  const { Today } = await import("../src/app/Today");
  const { ToastProvider } = await import("../src/components/Toast");
  const { MemoryRouter } = await import("react-router");
  const { localDate } = await import("../src/lib/hooks");
  const { addDays, mondayOf } = await import("../src/lib/dates");
  const today = localDate();
  const monday = mondayOf(today);
  const idx = Math.round((Date.parse(today) - Date.parse(monday)) / 864e5);

  const normal = {
    schemaVersion: 1 as const,
    id: "fam",
    type: "standalone" as const,
    title: "Fam",
    pillar: "family" as const,
    origin: "source" as const,
    publicDomain: false,
    summary: "s",
    estMinutes: 3,
    version: 1,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    cards: (["idea", "story", "fact", "challenge", "reflection"] as const).map((format, i) => ({
      id: `fam-0${i + 1}`,
      pillar: "family" as const,
      format,
      hook: `Plain hook number ${i + 1}`,
      body: "A body that is comfortably long enough.",
      mixable: true,
      version: 1,
    })),
  };
  const weekly = (id: string, track: "builder" | "earn", title: string) => ({
    schemaVersion: 1 as const,
    id,
    type: "build" as const,
    track,
    title,
    pillar: "mentor" as const,
    origin: "ai" as const,
    publicDomain: false,
    summary: "s",
    estMinutes: 6,
    version: 1,
    createdAt: monday,
    updatedAt: monday,
    weekOf: monday,
    ...(track === "earn"
      ? { modelId: "ai-automation-smes", stage: 2 }
      : { topicId: "llm-apis-in-practice" }),
    cards: Array.from({ length: 7 }, (_, i) => ({
      id: `${id}-0${i + 1}`,
      pillar: "mentor" as const,
      format: "idea" as const,
      hook: `${title} day ${i + 1}`,
      body: "A body that is comfortably long enough.",
      mixable: false,
      version: 1,
      releaseOn: addDays(monday, i),
    })),
  });
  const build = weekly("build-2099-w02", "builder", "Builder topic");
  const earn = weekly("earn-2099-w02", "earn", "Earn model");
  const renderToday = () =>
    render(
      <ToastProvider>
        <MemoryRouter>
          <Today />
        </MemoryRouter>
      </ToastProvider>,
    );
  const reset = async () => {
    cleanup();
    await new Promise((r) => setTimeout(r, 20));
    await Promise.all(db.tables.map((t) => t.clear()));
  };

  it("pins Builder first, then Earn, on top of the normal stack (stack + 2)", async () => {
    await reset();
    await db.packs.bulkPut([
      { id: "fam", version: 1, json: normal },
      { id: earn.id, version: 1, json: earn },
      { id: build.id, version: 1, json: build },
    ]);
    renderToday();
    expect(await screen.findByText(`Builder topic day ${idx + 1}`)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "7");
    const row = await db.daily.get(today);
    expect(row?.cardIds.slice(0, 2)).toEqual([build.cards[idx].id, earn.cards[idx].id]);
  });

  it("an Earn pack arriving late goes in at the reader's position", async () => {
    await reset();
    await db.packs.bulkPut([
      { id: "fam", version: 1, json: normal },
      { id: build.id, version: 1, json: build },
    ]);
    await db.daily.put({
      date: today,
      cardIds: [build.cards[idx].id, "fam-01", "fam-02", "fam-03"],
      packIds: [build.id, "fam", "fam", "fam"],
      position: 2,
    });
    renderToday();
    expect(await screen.findByText("Plain hook number 2")).toBeInTheDocument();
    await db.packs.put({ id: earn.id, version: 1, json: earn });
    expect(await screen.findByText(`Earn model day ${idx + 1}`)).toBeInTheDocument();
    await waitFor(async () =>
      expect((await db.daily.get(today))?.cardIds).toEqual([
        build.cards[idx].id,
        "fam-01",
        earn.cards[idx].id,
        "fam-02",
        "fam-03",
      ]),
    );
  });

  it("switching only the Earn track off leaves the Builder card", async () => {
    await reset();
    await db.packs.bulkPut([
      { id: "fam", version: 1, json: normal },
      { id: build.id, version: 1, json: build },
      { id: earn.id, version: 1, json: earn },
    ]);
    await db.settings.put({ key: "earnTrack", value: false });
    renderToday();
    expect(await screen.findByText(`Builder topic day ${idx + 1}`)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "6"),
    );
    expect((await db.daily.get(today))?.cardIds).not.toContain(earn.cards[idx].id);
  });
});
