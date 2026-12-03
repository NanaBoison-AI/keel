import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import type { Pack } from "../schema/content";
import { db } from "../src/lib/db";
import { addDays, dayName, mondayOf, localDate } from "../src/lib/dates";
import { ToastProvider } from "../src/components/Toast";
import { CodeBlock } from "../src/components/CodeBlock";
import { Markdown } from "../src/components/Markdown";
import { ProjectChecklist } from "../src/components/ProjectChecklist";
import { ThisWeeksBuild } from "../src/app/ThisWeeksBuild";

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
beforeEach(async () => {
  cleanup();
  // Clear rather than delete: a just-unmounted live query may still read the database.
  await Promise.all(db.tables.map((t) => t.clear()));
});

const project = {
  goal: "Ship a tiny model-calling service.",
  stack: ["Python", "AWS Lambda", "S3"],
  steps: ["Create the function", "Call the API", "Log token usage", "Add a budget alarm"],
  doneWhen: ["A request returns a completion"],
  stretch: ["Stream the response"],
  teardown: "Delete the Lambda function and the bucket.",
};
function buildPack(weekOf: string, id = "build-2099-w01"): Pack {
  return {
    schemaVersion: 1,
    id,
    type: "build",
    title: "LLM APIs in practice",
    pillar: "mentor",
    origin: "ai",
    publicDomain: false,
    summary: "One topic a week.",
    estMinutes: 6,
    version: 1,
    createdAt: weekOf,
    updatedAt: weekOf,
    weekOf,
    topicId: "llm-apis-in-practice",
    sources: [{ title: "Docs", url: "https://docs.example.com" }],
    cards: Array.from({ length: 7 }, (_, i) => ({
      id: `${id}-0${i + 1}`,
      pillar: "mentor",
      format: i === 5 ? "project" : i === 6 ? "recap" : "idea",
      hook: `Builder ${id} day ${i + 1} hook`,
      body: "A body that is comfortably long enough.",
      mixable: false,
      version: 1,
      releaseOn: addDays(weekOf, i),
      ...(i <= 4 ? { source: { url: `https://docs.example.com/${i}` } } : {}),
      ...(i === 5 ? { project } : {}),
    })),
  } as Pack;
}
const today = localDate();
const monday = mondayOf(today);
const todayIdx = Math.round((Date.parse(today) - Date.parse(monday)) / 864e5);

describe("Deck shows only released Builder cards", () => {
  const renderDeck = (url: string) =>
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/deck/:packId" element={<DeckLazy />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
  let DeckLazy: React.ComponentType;
  beforeAll(async () => {
    DeckLazy = (await import("../src/app/Deck")).Deck;
  });

  it("the stepper counts released cards only, and no future card is in the DOM", async () => {
    const p = buildPack(monday);
    await db.packs.put({ id: p.id, version: 1, json: p });
    renderDeck(`/deck/${p.id}`);
    await waitFor(() =>
      expect(screen.getByRole("progressbar")).toHaveAttribute(
        "aria-valuemax",
        String(todayIdx + 1),
      ),
    );
    for (let i = todayIdx + 1; i < 7; i++)
      expect(screen.queryByText(`Builder ${p.id} day ${i + 1} hook`)).toBeNull();
    expect(screen.getByRole("link", { name: /Week 1 · LLM APIs in practice/ })).toBeInTheDocument();
  });

  it("?card= opens the deck at that card", async () => {
    const p = buildPack(addDays(monday, -7), "build-2099-w02"); // last week: everything released
    await db.packs.put({ id: p.id, version: 1, json: p });
    renderDeck(`/deck/${p.id}?card=${p.id}-04`);
    expect(await screen.findByText(`Builder ${p.id} day 4 hook`)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
  });

  it("next week's pack (nothing released yet) is unavailable", async () => {
    const p = buildPack(addDays(monday, 7), "build-2099-w03");
    await db.packs.put({ id: p.id, version: 1, json: p });
    renderDeck(`/deck/${p.id}`);
    expect(await screen.findByText("That deck isn't available.")).toBeInTheDocument();
    expect(screen.queryByText(/day 1 hook/)).toBeNull();
  });
});

describe("Library", () => {
  it("lists Build weeks as 'Week N · topic', and hides next week's pack", async () => {
    const { Library } = await import("../src/app/Library");
    const now = buildPack(monday, "build-2099-w05");
    const next = buildPack(addDays(monday, 7), "build-2099-w06");
    await db.packs.bulkPut([
      { id: now.id, version: 1, json: now },
      { id: next.id, version: 1, json: next },
    ]);
    render(
      <MemoryRouter>
        <Library />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Week 5 · LLM APIs in practice")).toBeInTheDocument();
    expect(screen.queryByText("Week 6 · LLM APIs in practice")).toBeNull();
    expect(screen.getAllByText("Build week").length).toBeGreaterThan(0);
    expect(screen.getByText(/Written by Claude/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Build weeks" }));
    expect(screen.getByText("Week 5 · LLM APIs in practice")).toBeInTheDocument();
  });
});

describe("This week's build (Journey)", () => {
  it("lists released days, shows locked days as 'Unlocks <day>' without content", async () => {
    const p = buildPack(monday);
    render(
      <MemoryRouter>
        <ThisWeeksBuild pack={p} today={addDays(monday, 2)} />
      </MemoryRouter>,
    );
    expect(screen.getByText(`Builder ${p.id} day 3 hook`)).toBeInTheDocument();
    expect(screen.getByText(`Builder ${p.id} day 3 hook`).closest("a")).toHaveAttribute(
      "href",
      `/deck/${p.id}?card=${p.id}-03`,
    );
    expect(screen.getByText("Unlocks Thu")).toBeInTheDocument();
    expect(screen.getByText("Unlocks Sun")).toBeInTheDocument();
    expect(screen.queryByText(`Builder ${p.id} day 4 hook`)).toBeNull();
    expect(screen.queryByText("Weekend project")).toBeNull(); // only from Saturday
    expect(screen.getByText("Today")).toBeInTheDocument();
  });
  it("from Saturday shows the project's progress, opening the project card", async () => {
    const p = buildPack(monday);
    await db.projectChecks.put({ cardId: `${p.id}-06`, checkedSteps: [0, 2] });
    render(
      <MemoryRouter>
        <ThisWeeksBuild pack={p} today={addDays(monday, 5)} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("2 of 4 steps")).toBeInTheDocument();
    expect(screen.getByText("Weekend project").closest("a")).toHaveAttribute(
      "href",
      `/deck/${p.id}?card=${p.id}-06`,
    );
  });
  it("Journey shows it for the current week, and hides it when the track is off", async () => {
    const { Journey } = await import("../src/app/Journey");
    const p = buildPack(monday);
    await db.packs.put({ id: p.id, version: 1, json: p });
    const { unmount } = render(
      <MemoryRouter>
        <Journey />
      </MemoryRouter>,
    );
    expect(await screen.findByText("This week's build")).toBeInTheDocument();
    expect(screen.getAllByText(/^Unlocks /)).toHaveLength(6 - todayIdx);
    expect(screen.getByText(dayName(today), { selector: "span" })).toBeInTheDocument();
    unmount();
    await db.settings.put({ key: "builderTrack", value: false });
    render(
      <MemoryRouter>
        <Journey />
      </MemoryRouter>,
    );
    await screen.findByText("Up next");
    expect(screen.queryByText("This week's build")).toBeNull();
  });
});

describe("Card pieces", () => {
  it("code blocks: language label, no wrapping, copy button, kept out of the swipe", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <CodeBlock
        language="sql"
        snippet={"select id, embedding <-> $1 as d\nfrom docs order by d limit 5;"}
      />,
    );
    const block = screen.getByTestId("code-block");
    expect(block).toHaveAttribute("data-nogesture");
    expect(screen.getByText("sql")).toBeInTheDocument();
    expect(block.querySelector("pre")).toHaveClass("whitespace-pre", "overflow-x-auto");
    await userEvent.click(screen.getByRole("button", { name: "Copy sql code" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("order by d limit 5"));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    // pointerdown inside the block doesn't reach the swipeable card
    const outer = vi.fn();
    const parent = block.parentElement!;
    parent.addEventListener("pointerdown", outer);
    fireEvent.pointerDown(block.querySelector("pre")!);
    expect(outer).not.toHaveBeenCalled();
  });
  it("markdown supports inline code", () => {
    const { container } = render(
      <Markdown text={"Call `client.messages.create()` with a **schema**."} />,
    );
    expect(container.querySelector("code")?.textContent).toBe("client.messages.create()");
    expect(container.querySelector("strong")?.textContent).toBe("schema");
  });
  it("project checklist: goal, stack chips, large checkboxes that persist, progress", async () => {
    render(<ProjectChecklist cardId="build-x-06" project={project} />);
    expect(screen.getByText(project.goal)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Stack" }).querySelectorAll("li")).toHaveLength(3);
    expect(await screen.findByText("0 of 4 steps")).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(4);
    expect(boxes[0]).toHaveClass("min-h-[48px]");
    await userEvent.click(boxes[1]);
    await userEvent.click(boxes[3]);
    expect(await screen.findByText("2 of 4 steps")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")[1]).toHaveAttribute("aria-checked", "true");
    expect((await db.projectChecks.get("build-x-06"))?.checkedSteps).toEqual([1, 3]);
    expect(screen.getByText(/Delete the Lambda function/)).toBeInTheDocument();
    expect(screen.getByText("Stream the response")).toBeInTheDocument();
  });
});
