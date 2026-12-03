import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { Pack } from "../schema/content";
import { db } from "../src/lib/db";
import { addDays, localDate, mondayOf } from "../src/lib/dates";
import {
  aboutTime,
  DecisionLists,
  EconomicsBox,
  STOP_OFFSET,
  TaskChecklist,
} from "../src/components/EarnBoxes";
import { ProjectChecklist } from "../src/components/ProjectChecklist";
import { CardFace } from "../src/components/Card";
import { cardView } from "../src/lib/view";
import { ThisWeeksBuild } from "../src/app/ThisWeeksBuild";
import { groupEarnWeeks } from "../src/app/Library";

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
  await Promise.all(db.tables.map((t) => t.clear()));
});

const task = {
  minutes: 120,
  steps: ["List ten local businesses", "Note one repeated task each", "Pick three to approach"],
};
const economics = {
  startupCost: "Near zero beyond a laptop and an AI subscription.",
  timeToFirstSale: "Often several weeks, and it may not happen this month.",
  paymentRoute: "Paystack for local clients, settled in cedis; checked this month.",
  commonFailure: "Building before anyone has agreed to pay.",
  suits: "Developers who like talking to business owners.",
  notFor: "Anyone looking for passive income.",
};
const decision = {
  goIf: ["At least one paying client", "Delivery took under 10 hours"],
  stopIf: ["No one agreed to a paid pilot", "You dreaded the work"],
};
const project = {
  goal: "Talk to five potential buyers this weekend.",
  stack: ["Phone", "Google Sheets"],
  steps: ["Write five questions", "Book five calls", "Log what they pay for today"],
  doneWhen: ["Five conversations logged"],
};
function earnPack(
  weekOf: string,
  stage: number,
  modelId = "ai-automation-smes",
  title = "AI automation for small businesses",
  id?: string,
): Pack {
  const pid = id ?? `earn-${modelId}-${stage}`;
  return {
    schemaVersion: 1,
    id: pid,
    type: "build",
    track: "earn",
    title,
    pillar: "mentor",
    origin: "ai",
    publicDomain: false,
    summary: "One model, four weeks.",
    estMinutes: 6,
    version: 1,
    createdAt: weekOf,
    updatedAt: weekOf,
    weekOf,
    modelId,
    stage,
    sources: [{ title: "Paystack", url: "https://paystack.com/gh" }],
    cards: Array.from({ length: 7 }, (_, i) => ({
      id: `${pid}-0${i + 1}`,
      pillar: "mentor",
      format: i === 5 ? "project" : i === 6 ? "recap" : "idea",
      hook: `${title} week ${stage} day ${i + 1}`,
      body: "A body that is comfortably long enough.",
      mixable: false,
      version: 1,
      releaseOn: addDays(weekOf, i),
      ...(i <= 4 ? { task } : {}),
      ...(i === 0 ? { source: { url: "https://paystack.com/gh" } } : {}),
      ...(i === 0 && stage === 1 ? { economics } : {}),
      ...(i === 5 ? { project } : {}),
      ...(i === 6 && stage === 4 ? { decision } : {}),
    })),
  } as Pack;
}

describe("Earn card pieces", () => {
  it("time estimates read naturally", () => {
    expect(aboutTime(120)).toBe("About 2 h");
    expect(aboutTime(90)).toBe("About 1.5 h");
    expect(aboutTime(45)).toBe("About 45 min");
  });

  it("the weekday task: time, steps as a checklist, ticks saved by card id", async () => {
    render(<TaskChecklist cardId="earn-x-02" task={task} />);
    expect(screen.getByText("Today's task · About 2 h")).toBeInTheDocument();
    expect(await screen.findByText("0 of 3 steps")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("checkbox")[2]);
    expect(await screen.findByText("1 of 3 steps")).toBeInTheDocument();
    expect((await db.projectChecks.get("earn-x-02"))?.checkedSteps).toEqual([2]);
  });

  it("the economics box lists all six facts, calmly labelled", () => {
    render(<EconomicsBox economics={economics} />);
    const box = screen.getByTestId("economics");
    for (const label of [
      "Startup cost",
      "Time to a first sale",
      "How you get paid",
      "Usually fails because",
      "Suits",
      "Not for",
    ]) {
      expect(within(box).getByText(label)).toBeInTheDocument();
    }
    expect(within(box).getByText(economics.paymentRoute)).toBeInTheDocument();
  });

  it("the go/no-go: two checkable lists, ticks saved like project checks", async () => {
    render(<DecisionLists cardId="earn-x-07" decision={decision} />);
    expect(screen.getByText("Keep going if…")).toBeInTheDocument();
    expect(screen.getByText("Stop if…")).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(4);
    await userEvent.click(boxes[1]); // keep going: second line
    await userEvent.click(boxes[2]); // stop: first line
    await waitFor(async () =>
      expect((await db.projectChecks.get("earn-x-07"))?.checkedSteps).toEqual([1, STOP_OFFSET]),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("checkbox")[2]).toHaveAttribute("aria-checked", "true"),
    );
  });

  it("Saturday on an Earn week is a weekend sprint with tools", () => {
    render(<ProjectChecklist cardId="earn-x-06" project={project} variant="earn" />);
    expect(screen.getByText("Weekend sprint (~10 h)")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Tools" })).toBeInTheDocument();
    expect(screen.queryByText("Weekend project")).toBeNull();
    cleanup();
    render(<ProjectChecklist cardId="build-x-06" project={project} />);
    expect(screen.getByText("Weekend project")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Stack" })).toBeInTheDocument();
  });

  it("an Earn card shows its footer, sources, economics and task", () => {
    const p = earnPack("2026-11-30", 1);
    render(
      <MemoryRouter>
        <CardFace view={cardView(p.cards[0], p)} expanded={false} onToggleExpand={() => {}} />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(
        "Earn · AI automation for small businesses · Week 1 of 4 · Day 1 of 7 · Written by Claude",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sources" })).toHaveAttribute(
      "href",
      "https://paystack.com/gh",
    );
    expect(screen.getByTestId("economics")).toBeInTheDocument();
    expect(screen.getByTestId("task")).toBeInTheDocument();
  });

  it("a card without its own source still links to the week's sources", () => {
    const p = earnPack("2026-11-30", 2);
    render(
      <MemoryRouter>
        <CardFace view={cardView(p.cards[3], p)} expanded={false} onToggleExpand={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Sources" })).toHaveAttribute(
      "href",
      "https://paystack.com/gh",
    );
  });

  it("stage 4 Sunday shows the go/no-go", () => {
    const p = earnPack("2026-11-30", 4);
    render(
      <MemoryRouter>
        <CardFace view={cardView(p.cards[6], p)} expanded={false} onToggleExpand={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("decision")).toBeInTheDocument();
    expect(screen.getByText(/Week 4 of 4 · Day 7 of 7/)).toBeInTheDocument();
  });
});

describe("Journey: This week's earn", () => {
  it("shows the model and week, released days, locked days, and the sprint from Saturday", async () => {
    const monday = "2026-11-30";
    const p = earnPack(monday, 2);
    const { unmount } = render(
      <MemoryRouter>
        <ThisWeeksBuild pack={p} today={addDays(monday, 2)} label="This week's earn" />
      </MemoryRouter>,
    );
    const region = screen.getByRole("region", { name: "This week's earn" });
    expect(within(region).getByText("Week 2 of 4 · Written by Claude")).toBeInTheDocument();
    expect(within(region).getByText("AI automation for small businesses")).toBeInTheDocument();
    expect(within(region).getByText("Unlocks Thu")).toBeInTheDocument();
    expect(within(region).queryByText(/week 2 day 4/)).toBeNull();
    unmount();
    render(
      <MemoryRouter>
        <ThisWeeksBuild pack={p} today={addDays(monday, 5)} label="This week's earn" />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Weekend sprint")).toBeInTheDocument();
  });

  it("sits below This week's build, and goes away when the Earn track is off", async () => {
    const { Journey } = await import("../src/app/Journey");
    const today = localDate();
    const monday = mondayOf(today);
    const build = {
      ...earnPack(monday, 1, "x", "Builder topic", "build-2099-w09"),
      track: "builder" as const,
      modelId: undefined,
      stage: undefined,
      topicId: "llm-apis-in-practice",
    };
    const earn = earnPack(
      monday,
      1,
      "ai-automation-smes",
      "AI automation for small businesses",
      "earn-2099-w09",
    );
    await db.packs.bulkPut([
      { id: build.id, version: 1, json: build },
      { id: earn.id, version: 1, json: earn },
    ]);
    const { unmount } = render(
      <MemoryRouter>
        <Journey />
      </MemoryRouter>,
    );
    const earnHeading = await screen.findByText("This week's earn");
    const buildHeading = screen.getByText("This week's build");
    expect(
      buildHeading.compareDocumentPosition(earnHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    unmount();
    await db.settings.put({ key: "earnTrack", value: false });
    render(
      <MemoryRouter>
        <Journey />
      </MemoryRouter>,
    );
    await screen.findByText("This week's build");
    expect(screen.queryByText("This week's earn")).toBeNull();
  });
});

describe("Library: Earn weeks", () => {
  it("groups Earn weeks by model, in stage order, in place of the first one", () => {
    const a2 = earnPack("2026-11-09", 2, "model-a");
    const a1 = earnPack("2026-11-02", 1, "model-a");
    const b1 = earnPack("2026-11-30", 1, "model-b");
    const a3 = earnPack("2026-11-16", 3, "model-a");
    const book = { id: "book" } as Pack;
    const other = { id: "zeta" } as Pack;
    const out = groupEarnWeeks([book, b1, a2, other, a3, a1]);
    expect(out.map((p) => p.id)).toEqual(["book", a1.id, a2.id, a3.id, b1.id, "zeta"]);
  });

  it("filters to Earn weeks, labelled with model and week", async () => {
    const { Library } = await import("../src/app/Library");
    const today = localDate();
    const monday = mondayOf(today);
    const e1 = earnPack(
      addDays(monday, -7),
      1,
      "ai-automation-smes",
      "AI automation for small businesses",
      "earn-2099-w10",
    );
    const e2 = earnPack(
      monday,
      2,
      "ai-automation-smes",
      "AI automation for small businesses",
      "earn-2099-w11",
    );
    await db.packs.bulkPut([
      { id: e2.id, version: 1, json: e2 },
      { id: e1.id, version: 1, json: e1 },
    ]);
    render(
      <MemoryRouter>
        <Library />
      </MemoryRouter>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Earn" }));
    const titles = screen
      .getAllByText(/AI automation for small businesses · Week \d of 4/)
      .map((n) => n.textContent);
    expect(titles).toEqual([
      "AI automation for small businesses · Week 1 of 4",
      "AI automation for small businesses · Week 2 of 4",
    ]);
    expect(screen.getAllByText("Earn week")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Build weeks" }));
    expect(screen.queryByText(/Week \d of 4/)).toBeNull();
  });
});
