import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import type { Pack, Scene, Watch } from "../schema/content";
import { SceneView } from "../src/components/watch/SceneView";
import { fit } from "../src/components/watch/kit";
import { cyclePositions } from "../src/components/watch/CycleScene";
import { WatchButton } from "../src/components/WatchButton";
import { WatchPlayer } from "../src/app/Watch";
import { WORST_CASE_SCENES, maxText } from "../src/lib/watchSamples";
import { sceneText } from "../src/lib/watch";
import { Scene as SceneSchema } from "../schema/content";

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
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Inline transforms that move or scale (Tailwind translate classes are static layout, not motion). */
const movingTransforms = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement | SVGElement>("*")]
    .map((el) => el.style?.transform ?? "")
    .filter((t) => t && t !== "none" && /translate|scale|rotate/.test(t));

describe("scene templates with worst-case text", () => {
  it("the worst-case samples are valid scenes at their maximum lengths", () => {
    for (const s of WORST_CASE_SCENES) expect(SceneSchema.safeParse(s).success, s.id).toBe(true);
    expect(maxText(80)).toHaveLength(80);
    const types = new Set(WORST_CASE_SCENES.map((s) => s.type));
    expect(types.size).toBe(12); // every scene type
  });

  for (const scene of WORST_CASE_SCENES) {
    it(`${scene.id}: renders all of its text once revealed`, () => {
      const { container } = render(<SceneView scene={scene} t={Infinity} reduced={false} />);
      const text = container.textContent ?? "";
      const words = sceneText(scene)
        .replace(/^Recap: /, "")
        .split(/[\s:;.,“”]+/)
        // Words only: numbers are formatted for display; "then"/"round again" are spoken glue.
        .filter(
          (w) => w.length > 3 && /^[A-Za-z']+$/.test(w) && !["then", "again", "round"].includes(w),
        );
      for (const w of words) expect(text, `${scene.id} shows "${w}"`).toContain(w);
    });

    it(`${scene.id}: reduced motion uses no movement or scaling`, () => {
      const { container } = render(<SceneView scene={scene} t={0} reduced />);
      expect(movingTransforms(container)).toEqual([]);
      cleanup();
      const after = render(<SceneView scene={scene} t={Infinity} reduced />);
      expect(movingTransforms(after.container)).toEqual([]);
    });
  }

  it("without reduced motion, items do move in", () => {
    const list = WORST_CASE_SCENES.find((s) => s.type === "list")!;
    const { container } = render(<SceneView scene={list} t={0} reduced={false} />);
    expect(movingTransforms(container).length).toBeGreaterThan(0);
  });

  it("long text steps down to a smaller size", () => {
    const ladder: [number, string][] = [
      [50, "big"],
      [90, "mid"],
      [140, "small"],
    ];
    expect(fit(10, ladder)).toBe("big");
    expect(fit(90, ladder)).toBe("mid");
    expect(fit(140, ladder)).toBe("small");
    expect(fit(500, ladder)).toBe("small");
  });

  it("cycle nodes sit on a ring, top first, clockwise, inside the box", () => {
    for (const n of [3, 4, 5, 6]) {
      const pos = cyclePositions(n);
      expect(pos[0].x).toBeCloseTo(50);
      expect(pos[0].y).toBeLessThan(pos[1].y); // the second node is lower, to the right
      expect(pos[1].x).toBeGreaterThan(50);
      for (const p of pos) {
        expect(p.x).toBeGreaterThanOrEqual(14);
        expect(p.x).toBeLessThanOrEqual(86);
        expect(p.y).toBeGreaterThanOrEqual(10);
        expect(p.y).toBeLessThanOrEqual(90);
      }
    }
  });

  it("statement emphasis is highlighted inside the sentence", () => {
    const s = WORST_CASE_SCENES.find((x) => x.type === "statement") as Extract<
      Scene,
      { type: "statement" }
    >;
    render(<SceneView scene={s} t={Infinity} reduced={false} />);
    expect(screen.getByText(s.emphasis!).tagName).toBe("SPAN");
  });

  it("numbers count up from zero and land on the exact value", () => {
    const s: Scene = { id: "n", type: "number", duration: 6, value: "1,250 men", label: "Label" };
    const { container, rerender } = render(<SceneView scene={s} t={0} reduced={false} />);
    expect(container.textContent).toContain("0 men");
    rerender(<SceneView scene={s} t={5} reduced={false} />);
    expect(container.textContent).toContain("1,250 men");
  });
});

const small: Watch = {
  version: 1,
  scenes: [
    { id: "a", type: "title", duration: 5, title: "Opening title" },
    {
      id: "b",
      type: "statement",
      duration: 5,
      text: "The second scene says this.",
      cardRef: "p-02",
    },
    { id: "c", type: "action", duration: 5, title: "Try it", text: "Do the small thing today." },
    { id: "d", type: "recap", duration: 5, items: ["First", "Second", "Third"] },
  ],
};

function player(over: Partial<React.ComponentProps<typeof WatchPlayer>> = {}) {
  const calls = {
    exit: vi.fn(),
    openCard: vi.fn(),
    readDeck: vi.fn(),
    recap: vi.fn(),
    scene: vi.fn(),
    ended: vi.fn(),
  };
  render(
    <WatchPlayer
      watch={small}
      title="Demo"
      onExit={calls.exit}
      onOpenCard={calls.openCard}
      onReadDeck={calls.readDeck}
      onToggleRecap={calls.recap}
      onSceneChange={calls.scene}
      onEnded={calls.ended}
      {...over}
    />,
  );
  return calls;
}
const live = () => screen.getByTestId("watch-live").textContent;

describe("the player", () => {
  it("announces each scene's text politely to screen readers", () => {
    player();
    const region = screen.getByTestId("watch-live");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(live()).toBe("Opening title");
  });

  it("is operable by keyboard: arrows, space and Esc", () => {
    const calls = player();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(live()).toBe("The second scene says this.");
    expect(calls.scene).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(live()).toBe("Opening title");
    fireEvent.keyDown(window, { key: " " });
    expect(screen.getByRole("dialog", { name: "Paused" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resume" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(calls.exit).toHaveBeenCalledTimes(1);
  });

  it("has a visible play/pause button and screen-reader scene buttons", () => {
    player();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("dialog", { name: "Paused" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next scene" }));
    expect(live()).toBe("The second scene says this.");
  });

  it("paused on a scene that retells a card: Open card, Read the deck, Close", () => {
    const calls = player({ startIndex: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: "Open card" }));
    expect(calls.openCard).toHaveBeenCalledWith("p-02");
    fireEvent.click(screen.getByRole("button", { name: "Read the deck" }));
    expect(calls.readDeck).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(calls.exit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close the Watch" }));
    expect(calls.exit).toHaveBeenCalledTimes(2);
  });

  it("no Open card on scenes without a cardRef", () => {
    player();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.queryByRole("button", { name: "Open card" })).toBeNull();
  });

  it("auto-advances on the clock and ends on the recap with its actions", () => {
    vi.useFakeTimers();
    const calls = player({ startIndex: 2 });
    act(() => void vi.advanceTimersByTime(5100));
    expect(live()).toMatch(/^Recap: 1\. First/);
    act(() => void vi.advanceTimersByTime(5100));
    expect(calls.ended).toHaveBeenCalledTimes(1);
    expect(live()).toMatch(/^Recap/); // the recap stays up
    fireEvent.click(screen.getByRole("button", { name: "Save the recap" }));
    expect(calls.recap).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Read the full deck" }));
    expect(calls.readDeck).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Watch again" }));
    expect(live()).toBe("Opening title");
  });

  it("taps: right half next, left half previous; swipe down closes", () => {
    const calls = player();
    const stage = screen.getByTestId("watch-stage");
    stage.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600 }) as DOMRect;
    const tap = (x: number, y = 300, y2 = y) => {
      fireEvent.pointerDown(stage, { clientX: x, clientY: y });
      fireEvent.pointerMove(stage, { clientX: x, clientY: y2 });
      fireEvent.pointerUp(stage, { clientX: x, clientY: y2 });
    };
    tap(300);
    expect(live()).toBe("The second scene says this.");
    tap(100);
    expect(live()).toBe("Opening title");
    tap(200, 100, 300);
    expect(calls.exit).toHaveBeenCalled();
  });

  it("press and hold pauses without the overlay; release resumes", () => {
    vi.useFakeTimers();
    player();
    const stage = screen.getByTestId("watch-stage");
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 300 });
    act(() => void vi.advanceTimersByTime(400));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(8000)); // the clock is stopped
    expect(live()).toBe("Opening title");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.pointerUp(stage, { clientX: 200, clientY: 300 });
    act(() => void vi.advanceTimersByTime(5200));
    expect(live()).toBe("The second scene says this.");
  });
});

describe("Watch entry points", () => {
  const pack = (over: Partial<Pack>): Pack =>
    ({
      id: "p",
      type: "book",
      origin: "source",
      title: "Demo",
      pillar: "mind",
      cards: [],
      watch: { version: 1, scenes: Array(20).fill({ duration: 15 }) },
      ...over,
    }) as unknown as Pack;
  const show = (p: Pack) =>
    render(
      <MemoryRouter>
        <WatchButton pack={p} />
      </MemoryRouter>,
    );

  it("shows 'Watch · 5 min' with a link to the player", async () => {
    show(pack({}));
    const link = screen.getByRole("link", { name: "Watch Demo, 5 min" });
    expect(link).toHaveTextContent("Watch · 5 min");
    expect(link).toHaveAttribute("href", "/watch/p");
    expect(link.querySelector("svg")).not.toBeNull(); // an icon, not an emoji
  });
  it("nothing for packs without a Watch, standalone or build packs", () => {
    show(pack({ watch: undefined }));
    show(pack({ type: "standalone" }));
    show(pack({ type: "build", origin: "ai" }));
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("the Library shows the button on packs with a Watch", async () => {
    const { db } = await import("../src/lib/db");
    const { Library } = await import("../src/app/Library");
    await db.packs.clear();
    const p = pack({
      summary: "s",
      estMinutes: 5,
      version: 1,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
      cards: [
        {
          id: "p-01",
          pillar: "mind",
          format: "idea",
          hook: "A hook here",
          body: "A body long enough",
          mixable: true,
          version: 1,
        },
      ],
    } as Partial<Pack>);
    await db.packs.bulkPut([
      { id: "p", version: 1, json: p },
      { id: "q", version: 1, json: { ...p, id: "q", title: "No watch", watch: undefined } },
    ]);
    render(
      <MemoryRouter>
        <Library />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText("No watch")).toBeInTheDocument());
    expect(screen.getAllByRole("link", { name: /^Watch / })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Demo" })).toHaveAttribute("href", "/deck/p");
  });
});

describe("deck play button", () => {
  const book = (id: string, watch: boolean): Pack =>
    ({
      schemaVersion: 1,
      id,
      type: "book",
      origin: "source",
      title: `Book ${id}`,
      author: "A",
      year: 2000,
      pillar: "mind",
      publicDomain: false,
      summary: "s",
      estMinutes: 5,
      version: 1,
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
      watch: watch ? { version: 1, scenes: Array(20).fill({ duration: 15 }) } : undefined,
      cards: [1, 2].map((n) => ({
        id: `${id}-0${n}`,
        pillar: "mind",
        format: "idea",
        hook: `Hook ${id} ${n} here`,
        body: "A body long enough to show",
        mixable: true,
        version: 1,
      })),
    }) as unknown as Pack;

  async function openDeck(id: string) {
    const { db } = await import("../src/lib/db");
    const { Deck } = await import("../src/app/Deck");
    const { ToastProvider } = await import("../src/components/Toast");
    const { Routes, Route } = await import("react-router");
    await db.packs.clear();
    await db.progress.clear();
    await db.packs.bulkPut([
      { id: "w", version: 1, json: book("w", true) },
      { id: "n", version: 1, json: book("n", false) },
    ]);
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={[`/deck/${id}`]}>
          <Routes>
            <Route path="/deck/:packId" element={<Deck />} />
            <Route path="/watch/:packId" element={<p>Watch screen for the pack</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    await waitFor(() =>
      expect(screen.getByRole("toolbar", { name: "Card controls" })).toBeInTheDocument(),
    );
  }

  it("sits beside the bookmark and opens the Watch", async () => {
    await openDeck("w");
    const buttons = screen
      .getAllByRole("button")
      .filter((b) => b.closest("[role=toolbar]") && !b.className.includes("sr-only"));
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Less like this",
      "Watch",
      "Save to Notebook",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Watch" }));
    expect(await screen.findByText("Watch screen for the pack")).toBeInTheDocument();
  });

  it("is not shown when the pack has no Watch", async () => {
    await openDeck("n");
    expect(screen.queryByRole("button", { name: "Watch" })).toBeNull();
  });
});
