import type { Scene, Watch } from "../../schema/content";

/** A string of exactly `n` characters made of real-looking words (worst case for wrapping). */
export function maxText(n: number, seed = "Wide"): string {
  const words = [
    seed,
    "harbour",
    "discipline",
    "steady",
    "keel",
    "judgment",
    "morning",
    "patience",
  ];
  let s = "";
  for (let i = 0; s.length < n; i++) s += (s ? " " : "") + words[i % words.length];
  return s.slice(0, n).trimEnd().padEnd(n, "x");
}
const M = maxText;

/** One scene of every type, every string at its maximum length (and lists at their maximum count). */
export const WORST_CASE_SCENES: Scene[] = [
  {
    id: "title",
    type: "title",
    duration: 6,
    kicker: M(40, "KICKER"),
    title: M(80, "Title"),
    subtitle: M(120, "Subtitle"),
  },
  {
    id: "statement",
    type: "statement",
    duration: 8,
    text: M(140, "Statement"),
    emphasis: M(140, "Statement").slice(30, 70),
  },
  {
    id: "list",
    type: "list",
    duration: 12,
    title: M(80, "List"),
    items: [1, 2, 3, 4, 5].map((i) => M(80, `Item${i}`)),
  },
  {
    id: "compare",
    type: "compare",
    duration: 14,
    title: M(80, "Compare"),
    left: { label: M(30, "Left"), points: [1, 2, 3, 4].map((i) => M(70, `L${i}`)) },
    right: { label: M(30, "Right"), points: [1, 2, 3, 4].map((i) => M(70, `R${i}`)) },
  },
  {
    id: "number",
    type: "number",
    duration: 7,
    value: "1,234,567,890.12",
    label: M(80, "Label"),
    context: M(120, "Context"),
  },
  {
    id: "number-word",
    type: "number",
    duration: 6,
    value: "Ten thousand yrs",
    label: M(80, "Label"),
    context: M(120, "Context"),
  },
  {
    id: "flow",
    type: "flow",
    duration: 12,
    title: M(80, "Flow"),
    steps: [1, 2, 3, 4, 5, 6].map((i) => M(50, `Step${i}`)),
  },
  {
    id: "cycle",
    type: "cycle",
    duration: 12,
    title: M(80, "Cycle"),
    steps: [1, 2, 3, 4, 5, 6].map((i) => M(40, `Node${i}`)),
  },
  {
    id: "timeline",
    type: "timeline",
    duration: 12,
    title: M(80, "Timeline"),
    events: [1, 2, 3, 4, 5, 6].map((i) => ({ when: M(24, `When${i}`), what: M(80, `What${i}`) })),
  },
  {
    id: "chart-bar",
    type: "chart",
    duration: 10,
    kind: "bar",
    title: M(80, "Bar chart"),
    unit: M(12, "Unit"),
    points: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
      label: M(16, `Label${i}`),
      value: i * 1234.5 - 3000,
    })),
    sourceNote: M(100, "Source"),
  },
  {
    id: "chart-line",
    type: "chart",
    duration: 10,
    kind: "line",
    title: M(80, "Line chart"),
    unit: M(12, "Unit"),
    points: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({
      label: `Q${i}`,
      value: Math.round(50 + 30 * Math.sin(i)),
    })),
    sourceNote: M(100, "Source"),
  },
  {
    id: "quote",
    type: "quote",
    duration: 10,
    text: M(240, "Quote"),
    attribution: M(100, "Attribution"),
  },
  { id: "action", type: "action", duration: 9, title: M(40, "Action"), text: M(160, "Do") },
  { id: "recap", type: "recap", duration: 12, items: [1, 2, 3].map((i) => M(90, `Recap${i}`)) },
];

export const WORST_CASE_WATCH: Watch = { version: 1, scenes: WORST_CASE_SCENES };
