/**
 * The starting layouts offered by "New board" (2026-12-18). Plain data, client-safe:
 * the server only checks the key; the editor turns `shapes` into Excalidraw elements
 * (`convertToExcalidrawElements`) the first time a board with no saved scene opens.
 *
 * Shapes are a small subset of Excalidraw's element skeletons, kept loose here so
 * this file needs no Excalidraw import (it is read by the server too).
 */

export const WHITEBOARD_TEMPLATE_KEYS = ["blank", "architecture", "flowchart", "retro", "journey", "database"] as const;
export type WhiteboardTemplateKey = (typeof WHITEBOARD_TEMPLATE_KEYS)[number];

export type TemplateShape = Record<string, unknown> & { type: string; x: number; y: number };

export type WhiteboardTemplate = {
  key: WhiteboardTemplateKey;
  name: string;
  description: string;
  shapes: TemplateShape[];
};

// Palette: Excalidraw's own light fills, so templates sit well in both themes.
const BLUE = "#a5d8ff";
const GREEN = "#b2f2bb";
const YELLOW = "#ffec99";
const RED = "#ffc9c9";
const GREY = "#e9ecef";

const box = (id: string, x: number, y: number, text: string, fill = BLUE, w = 180, h = 72): TemplateShape => ({
  type: "rectangle",
  id,
  x,
  y,
  width: w,
  height: h,
  backgroundColor: fill,
  fillStyle: "solid",
  roundness: { type: 3 },
  label: { text, fontSize: 18 },
});

const arrow = (from: string, to: string, x: number, y: number, dx: number, dy: number, text?: string): TemplateShape => ({
  type: "arrow",
  x,
  y,
  points: [[0, 0], [dx, dy]],
  start: { id: from },
  end: { id: to },
  ...(text ? { label: { text, fontSize: 14 } } : {}),
});

const heading = (x: number, y: number, text: string, size = 28): TemplateShape => ({ type: "text", x, y, text, fontSize: size });

const sticky = (x: number, y: number, text: string, fill = YELLOW): TemplateShape => ({
  type: "rectangle",
  x,
  y,
  width: 200,
  height: 120,
  backgroundColor: fill,
  fillStyle: "solid",
  strokeColor: "transparent",
  // A label takes its box's outline colour unless it has its own, and a sticky has none.
  label: { text, fontSize: 16, textAlign: "left", verticalAlign: "top", strokeColor: "#1e1e1e" },
});

const column = (x: number, title: string, notes: string[], fill: string): TemplateShape[] => [
  { type: "rectangle", x, y: 60, width: 240, height: 520, backgroundColor: GREY, fillStyle: "solid", strokeColor: "transparent", roundness: { type: 3 } },
  heading(x + 20, 80, title, 22),
  ...notes.map((text, i) => sticky(x + 20, 130 + i * 140, text, fill)),
];

const table = (id: string, x: number, y: number, name: string, columns: string[]): TemplateShape =>
  ({
    type: "rectangle",
    id,
    x,
    y,
    width: 220,
    height: 48 + columns.length * 26,
    backgroundColor: "#ffffff",
    fillStyle: "solid",
    // Square corners: a rounded one sits over the first letter of the top-left text.
    roundness: null,
    label: { text: [name, "—".repeat(10), ...columns].join("\n"), fontSize: 15, textAlign: "left", verticalAlign: "top", fontFamily: 3 },
  });

export const WHITEBOARD_TEMPLATES: WhiteboardTemplate[] = [
  { key: "blank", name: "Blank", description: "An empty board", shapes: [] },
  {
    key: "architecture",
    name: "Architecture",
    description: "Browser, cache, app, database",
    shapes: [
      box("a-browser", 0, 120, "Browser", GREY),
      box("a-cache", 280, 120, "Varnish"),
      box("a-app", 560, 120, "Drupal", GREEN),
      box("a-db", 840, 40, "MySQL", YELLOW),
      box("a-redis", 840, 200, "Redis", RED),
      arrow("a-browser", "a-cache", 180, 156, 100, 0, "HTTPS"),
      arrow("a-cache", "a-app", 460, 156, 100, 0, "miss"),
      arrow("a-app", "a-db", 740, 140, 100, -60),
      arrow("a-app", "a-redis", 740, 172, 100, 60),
    ],
  },
  {
    key: "flowchart",
    name: "Flowchart",
    description: "Start, a decision, two paths",
    shapes: [
      { type: "ellipse", id: "f-start", x: 40, y: 0, width: 180, height: 64, backgroundColor: GREEN, fillStyle: "solid", label: { text: "Start", fontSize: 18 } },
      box("f-step", 40, 130, "Do the thing"),
      { type: "diamond", id: "f-check", x: 30, y: 270, width: 200, height: 130, backgroundColor: YELLOW, fillStyle: "solid", label: { text: "Worked?", fontSize: 18 } },
      box("f-yes", 340, 300, "Ship it", GREEN),
      box("f-no", 40, 480, "Fix and retry", RED),
      arrow("f-start", "f-step", 130, 64, 0, 66),
      arrow("f-step", "f-check", 130, 202, 0, 68),
      arrow("f-check", "f-yes", 230, 335, 110, 0, "yes"),
      arrow("f-check", "f-no", 130, 400, 0, 80, "no"),
    ],
  },
  {
    key: "retro",
    name: "Sprint retro",
    description: "Went well, didn't, to try",
    shapes: [
      heading(0, 0, "Sprint retro"),
      ...column(0, "Went well", ["Shipped on time"], GREEN),
      ...column(280, "Didn't go well", ["Too many meetings"], RED),
      ...column(560, "Try next sprint", ["Pair on reviews"], YELLOW),
    ],
  },
  {
    key: "journey",
    name: "User journey",
    description: "Steps a person takes, with notes",
    shapes: [
      heading(0, 0, "User journey"),
      box("j-1", 0, 80, "Finds the site", BLUE, 170),
      box("j-2", 230, 80, "Searches", BLUE, 170),
      box("j-3", 460, 80, "Adds to cart", BLUE, 170),
      box("j-4", 690, 80, "Pays", GREEN, 170),
      arrow("j-1", "j-2", 170, 116, 60, 0),
      arrow("j-2", "j-3", 400, 116, 60, 0),
      arrow("j-3", "j-4", 630, 116, 60, 0),
      sticky(230, 200, "Results feel slow"),
      sticky(460, 200, "Coupon box is hard to find", RED),
    ],
  },
  {
    key: "database",
    name: "Database tables",
    description: "Tables and how they link",
    shapes: [
      table("d-orders", 0, 0, "orders", ["id", "user_id", "status", "created"]),
      table("d-items", 320, 0, "order_items", ["id", "order_id", "product_id", "qty"]),
      table("d-products", 640, 0, "products", ["id", "title", "price"]),
      arrow("d-orders", "d-items", 220, 60, 100, 0, "1 : many"),
      arrow("d-items", "d-products", 540, 60, 100, 0, "many : 1"),
    ],
  },
];

export function templateFor(key: string): WhiteboardTemplate {
  return WHITEBOARD_TEMPLATES.find((t) => t.key === key) ?? WHITEBOARD_TEMPLATES[0];
}
