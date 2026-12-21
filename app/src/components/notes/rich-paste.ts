/**
 * Rich answers pasted from ChatGPT or Claude, kept as they look.
 *
 * When you copy a selection, Chrome writes HTML with each element's styles inlined
 * (background, border, radius, display, font weight…), and the classes kept.
 * The editor's schema has no rule for a styled `div` or `span`, so ProseMirror
 * drops them and keeps the text: a method pill, a card and a flow box all came in
 * as one plain paragraph per line. This reads those styles before ProseMirror does
 * and rewrites what it recognises into the note's own nodes:
 *
 * - a short, rounded, filled or outlined label → a badge (`span[data-badge]`),
 *   coloured by its HTTP method or by its own hue, mapped onto a theme tone;
 * - a pill at the start of a row ("POST  /users / Create a user") → one paragraph
 *   that starts with a lead badge, the rest of the row after it, line by line;
 * - an outlined or filled rounded block → a card (`div[data-card]`); its tint, if
 *   any, becomes a tone; centred content stays centred;
 * - a row of boxes (a left-to-right flow) → a borderless row card;
 * - an arrow icon → an arrow character, so a flow keeps its arrows.
 *
 * ChatGPT's own copy (Cmd+C on its page, 2026-12-21) is different: it writes bare
 * `div`/`p`/`span`/`strong` with no styles or classes, so there is nothing to read
 * colours or frames from. For that, the shapes are recognised by structure alone:
 *
 * - a `div` of two or more step boxes (a bold title line, then a short line or
 *   two) → a top-to-bottom flow: step cards joined by ↓, tinted in turn;
 * - an HTTP method on its own in a `span`/`strong` → a method badge, and a `div`
 *   that starts with one → a lead-badge row; a `div` of such rows → a card;
 * - any other small `div` tree of short lines and nested boxes (a "Without / With"
 *   comparison, title-only layer boxes) → nested cards, panels side by side.
 *
 * The page's own colours are never kept: tones resolve to tokens, so the result
 * follows light and dark mode. Browser-only (DOMParser); the editor calls it from
 * `transformPastedHTML`.
 */

import type { CardTone } from "./editor-extensions";

/** Longest label that still reads as a badge rather than a styled sentence. */
const MAX_BADGE_CHARS = 24;
/** Longest badge text that still fits the fixed lead width (a method name). */
const MAX_LEAD_CHARS = 7;

const METHOD_TONES: Record<string, CardTone> = {
  GET: "info",
  POST: "success",
  PUT: "warning",
  PATCH: "warning",
  DELETE: "danger",
  HEAD: "neutral",
  OPTIONS: "neutral",
};

const BLOCK_TAGS = new Set(["DIV", "SECTION", "ARTICLE", "ASIDE", "FIGURE", "HEADER", "FOOTER", "MAIN", "NAV", "P", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "TABLE", "PRE", "BLOCKQUOTE", "HR", "DL"]);
/** Never rewritten: what the schema already reads well, or what isn't ours to restyle. */
const SKIP = "pre, code, kbd, table, a, svg, math, [data-badge], [data-card]";

const px = (value: string) => Number.parseFloat(value) || 0;
const text = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();

/* colours ---------------------------------------------------------------- */

/** `tinted`: enough colour to name a hue (a pale wash counts); `light`: 0 black … 1 white. */
type Paint = { hue: number; tinted: boolean; light: number; alpha: number };

/** Reads the colour forms Chrome writes (rgb, hex, hsl, oklch) as hue, tint and lightness. */
function paint(value: string): Paint | null {
  const v = value.trim().toLowerCase();
  if (!v || v === "transparent" || v === "none" || v.startsWith("var(")) return null;
  const nums = (v.match(/-?[\d.]+%?/g) ?? []).map((n) => (n.endsWith("%") ? px(n) / 100 : px(n)));
  if (v.startsWith("oklch")) {
    const [l = 0, c = 0, h = 0, a = 1] = nums;
    // oklch hues run red 25, orange 55, yellow 100, green 145, cyan 200, blue 260, purple 305
    return { hue: oklchToHsl(h), tinted: c >= 0.015, light: l > 1 ? l / 100 : l, alpha: a };
  }
  if (v.startsWith("hsl")) {
    const [h = 0, sat = 0, l = 0, a = 1] = nums;
    return { hue: h, tinted: sat >= 0.25 && l < 0.99 && l > 0.02, light: l, alpha: a };
  }
  let r = 0, g = 0, b = 0, a = 1;
  if (v.startsWith("#")) {
    const hex = v.slice(1);
    const full = hex.length <= 4 ? [...hex].map((ch) => ch + ch).join("") : hex;
    [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16));
    if (full.length === 8) a = Number.parseInt(full.slice(6, 8), 16) / 255;
  } else if (v.startsWith("rgb")) {
    [r = 0, g = 0, b = 0, a = 1] = nums;
  } else {
    return null;
  }
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
  const d = max - min, light = (max + min) / 2;
  const sat = d ? d / (1 - Math.abs(2 * light - 1)) : 0;
  let hue = 0;
  if (d) {
    if (max === r / 255) hue = 60 * (((g - b) / 255 / d) % 6);
    else if (max === g / 255) hue = 60 * ((b - r) / 255 / d + 2);
    else hue = 60 * ((r - g) / 255 / d + 4);
  }
  return { hue: (hue + 360) % 360, tinted: d >= 0.03 && sat >= 0.25, light, alpha: a };
}

/** oklch's hue wheel is offset from hsl's; this lines up the six names we care about. */
function oklchToHsl(h: number) {
  const stops: Array<[number, number]> = [[0, 345], [25, 0], [55, 30], [100, 55], [145, 125], [200, 190], [260, 220], [305, 275], [360, 345]];
  for (let i = 1; i < stops.length; i++) {
    const [a, x] = stops[i - 1], [b, y] = stops[i];
    if (h <= b) return x + ((h - a) / (b - a)) * (((y - x + 540) % 360) - 180);
  }
  return h;
}

function toneOfPaint(p: Paint | null): CardTone | null {
  if (!p || p.alpha < 0.05 || !p.tinted) return null;
  const h = p.hue;
  if (h < 18 || h >= 330) return "danger";
  if (h < 70) return "warning";
  if (h < 165) return "success";
  if (h < 250) return "info";
  return "accent";
}

/** Tailwind-style colour names in a class list, for when the styles didn't come along. */
function toneOfClass(className: string): CardTone | null {
  const c = className.toLowerCase();
  if (/\b(bg|border|text)-(red|rose)-/.test(c)) return "danger";
  if (/\b(bg|border|text)-(orange|amber|yellow)-/.test(c)) return "warning";
  if (/\b(bg|border|text)-(green|emerald|lime|teal)-/.test(c)) return "success";
  if (/\b(bg|border|text)-(blue|sky|cyan|indigo)-/.test(c)) return "info";
  if (/\b(bg|border|text)-(purple|violet|fuchsia|pink)-/.test(c)) return "accent";
  return null;
}

/* shapes ----------------------------------------------------------------- */

const hasFill = (el: HTMLElement) => {
  const p = paint(el.style.backgroundColor);
  // white or black paper is no fill; a grey or a pale tint is
  if (p) return p.alpha > 0.05 && (p.tinted || (p.light < 0.96 && p.light > 0.03));
  return /\bbg-(?!transparent|white|black|inherit|none)/.test(el.className);
};

const hasBorder = (el: HTMLElement) => {
  const s = el.style;
  const sides = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].filter(Boolean);
  if (sides.length) return sides.filter((w) => px(w) > 0).length >= 3 && !/none|hidden/.test(s.borderStyle);
  if (s.borderWidth) return px(s.borderWidth) > 0 && !/none|hidden/.test(s.borderStyle);
  return /(^|\s)border(\s|$)|\bborder-\d/.test(el.className);
};

const hasRadius = (el: HTMLElement) =>
  px(el.style.borderRadius || el.style.borderTopLeftRadius) > 0 || /\b(rounded|pill|badge|chip)/.test(el.className);

const isRow = (el: HTMLElement) => {
  const display = el.style.display || (/(^|\s)(inline-)?flex(\s|$)/.test(el.className) ? "flex" : /(^|\s)grid(\s|$)/.test(el.className) ? "grid" : "");
  if (!/flex|grid/.test(display)) return false;
  if (display.includes("grid")) return !/\bgrid-cols-1\b/.test(el.className) && !/^\s*(1fr|100%)\s*$/.test(el.style.gridTemplateColumns || "");
  return !/column/.test(el.style.flexDirection) && !/\bflex-col\b/.test(el.className);
};

const isCentered = (el: HTMLElement) =>
  el.style.textAlign === "center" || /\btext-center\b/.test(el.className) ||
  ((/column/.test(el.style.flexDirection) || /\bflex-col\b/.test(el.className)) && (el.style.alignItems === "center" || /\bitems-center\b/.test(el.className)));

const elementChildren = (el: Element) => [...el.children].filter((c) => text(c) || c.querySelector("img, svg"));

/** A short styled label with nothing block-shaped inside it. */
function isBadge(el: HTMLElement) {
  if (el.closest(SKIP) || el.querySelector(SKIP)) return false;
  const label = text(el);
  if (!label || label.length > MAX_BADGE_CHARS) return false;
  if ([...el.querySelectorAll("*")].some((c) => BLOCK_TAGS.has(c.tagName) && c.tagName !== "DIV")) return false;
  if (/\b(badge|pill|chip|tag|label)\b/.test(el.className)) return true;
  // A short line in a block box is a flow step, not a pill, unless it is laid out inline.
  if (BLOCK_TAGS.has(el.tagName) && !/inline/.test(el.style.display) && !/\b(inline-flex|inline-block|rounded-full)\b/.test(el.className) && px(el.style.borderRadius) < 999) return false;
  return hasRadius(el) && (hasFill(el) || hasBorder(el));
}

function badgeTone(el: HTMLElement): CardTone {
  const label = text(el).toUpperCase();
  return METHOD_TONES[label]
    ?? toneOfPaint(paint(el.style.backgroundColor))
    ?? toneOfPaint(paint(el.style.color))
    ?? toneOfPaint(paint(el.style.borderColor || el.style.borderTopColor))
    ?? toneOfClass(el.className)
    ?? "neutral";
}

/** A rounded block that is outlined or tinted: the shape of a card, callout or flow step. */
function isCard(el: HTMLElement) {
  if (!BLOCK_TAGS.has(el.tagName) || /^(P|H\d|LI|UL|OL|TABLE|PRE|HR)$/.test(el.tagName)) return false;
  if (el.closest("pre, table, [data-badge]")) return false;
  if (!text(el)) return false;
  // A frame around a code block or a table (both already have their own look).
  for (const inner of el.querySelectorAll("pre, table")) if (text(inner).length >= text(el).length * 0.9) return false;
  return hasRadius(el) && (hasBorder(el) || hasFill(el));
}

function cardTone(el: HTMLElement): CardTone {
  if (!hasFill(el)) return "neutral";
  return toneOfPaint(paint(el.style.backgroundColor)) ?? toneOfClass(el.className) ?? "neutral";
}

/* structure only (ChatGPT's copy has no styles) ------------------------------ */

const METHOD = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/;
/** Longest text a flow step holds; anything longer is prose, not a box. */
const MAX_STEP_CHARS = 200;

/** A `span`/`strong` that is only an HTTP method name, outside code, links, tables and headings. */
const isMethodWord = (el: HTMLElement) =>
  /^(SPAN|STRONG|B)$/.test(el.tagName) && METHOD.test(text(el)) && !el.closest("pre, code, a, table, h1, h2, h3, h4, h5, h6, [data-badge]");

/** Its text is all bold: a title line. */
const isBoldLine = (el: Element) => {
  const strong = el.matches("strong, b") ? el : el.querySelector("strong, b");
  return Boolean(strong && text(el) && text(strong) === text(el));
};

/** A box in a flow: a bold title line, then one or two short lines, nothing heavier. */
function isStep(el: Element) {
  if (el.tagName !== "DIV" || text(el).length > MAX_STEP_CHARS) return false;
  if (el.querySelector("pre, table, ul, ol, img, h1, h2, h3, h4, h5, h6, [data-card]")) return false;
  const kids = elementChildren(el);
  if (kids.length < 2 || kids.length > 3) return false;
  const [title, ...rest] = kids;
  return isBoldLine(title) && rest.every((k) => /^(SPAN|P|DIV|SMALL|CODE)$/.test(k.tagName) && !isBoldLine(k));
}

/** The tints a flow's boxes take in turn after the first (which is where it starts). */
const FLOW_TONES: CardTone[] = ["info", "accent", "warning", "success"];

/** A run of step boxes → a centred top-to-bottom flow: one card per step, ↓ between them. */
function makeFlow(doc: Document, el: HTMLElement) {
  const flow = doc.createElement("div");
  flow.dataset.card = "neutral";
  flow.dataset.layout = "flow";
  let step = 0;
  for (const kid of elementChildren(el)) {
    if (isStep(kid)) {
      if (step > 0) flow.insertAdjacentHTML("beforeend", "<p>↓</p>");
      const box = doc.createElement("div");
      box.dataset.card = step === 0 ? "neutral" : FLOW_TONES[(step - 1) % FLOW_TONES.length];
      box.dataset.layout = "stack";
      box.innerHTML = lines(kid).map((line) => `<p>${line}</p>`).join("");
      flow.append(box);
      step++;
    } else {
      // a caption under the flow ("Data returns through …")
      flow.insertAdjacentHTML("beforeend", lines(kid).map((line) => `<p>${line}</p>`).join(""));
    }
  }
  el.replaceWith(flow);
}

/** Most text a box-only diagram holds; more is an answer's prose, not a picture. */
const MAX_DIAGRAM_CHARS = 800;
/** Longest single line in a diagram box. */
const MAX_DIAGRAM_LINE = 140;

/** A `div` with real content, not a wrapper around exactly one other `div`. */
const isWrapper = (el: Element) => {
  const kids = elementChildren(el);
  return kids.length === 1 && kids[0].tagName === "DIV" && text(kids[0]) === text(el);
};

/**
 * A bare `div` tree of short lines and nested boxes, the shape ChatGPT's copy
 * leaves of a diagram (a comparison, a stack of layers…). Answers' own prose,
 * tables, code, lists and headings never sit in one, so their wrappers don't match.
 */
function isDiagramTree(el: Element) {
  if (el.tagName !== "DIV" || el.closest("[data-card], pre, table, li")) return false;
  const all = text(el);
  if (!all || all.length > MAX_DIAGRAM_CHARS || isWrapper(el)) return false;
  if (el.querySelector("pre, table, ul, ol, h1, h2, h3, h4, h5, h6, img, blockquote, hr")) return false;
  if (elementChildren(el).length < 2 || !el.querySelector(":scope div")) return false;
  // every line is short: a long paragraph means this is text, not boxes
  return [...el.querySelectorAll("p, span, div")].every((n) => n.querySelector("p, div") || text(n).length <= MAX_DIAGRAM_LINE);
}

/** A box that is a panel of its own (a title and more), rather than a one-line label. */
const isPanel = (el: Element) => el.tagName === "DIV" && elementChildren(el).length >= 2;

/**
 * A diagram tree → nested cards, centred: each `div` a box, each line a paragraph.
 * Two or more panels side by side are columns (a comparison); a run of two or more
 * one-line boxes is tinted in turn, like a flow's steps.
 */
function diagramCard(doc: Document, el: Element, depth: number): HTMLElement {
  while (isWrapper(el)) el = elementChildren(el)[0];
  const card = doc.createElement("div");
  const kids = elementChildren(el);
  const panels = kids.filter(isPanel);
  const columns = panels.length >= 2 && kids.length - panels.length <= 1;
  card.dataset.card = "neutral";
  card.dataset.layout = columns ? "row" : "stack";
  card.dataset.align = "center";
  // the outer frame of a comparison is the two columns' own
  if (depth === 0 && columns) card.dataset.plain = "";
  const boxes = kids.filter((k) => k.tagName === "DIV" && !isPanel(k));
  let tint = 0;
  for (const node of [...el.childNodes]) {
    if (node instanceof Element && node.tagName === "DIV" && text(node)) {
      const box = diagramCard(doc, node, depth + 1);
      if (boxes.length >= 2 && !isPanel(node)) box.dataset.card = FLOW_TONES[tint++ % FLOW_TONES.length];
      card.append(box);
    } else if ((node.textContent ?? "").trim()) {
      const lineHtml = node instanceof Element ? lines(node) : [node.textContent!.trim()];
      card.insertAdjacentHTML("beforeend", lineHtml.map((line) => `<p>${line}</p>`).join(""));
    }
  }
  return card;
}

/* rewriting -------------------------------------------------------------- */

function makeBadge(doc: Document, el: HTMLElement, lead = false) {
  const span = doc.createElement("span");
  span.dataset.badge = badgeTone(el);
  if (lead) span.dataset.lead = "";
  span.textContent = text(el);
  return span;
}

/**
 * An element's text as lines of inline HTML: block children each give a line. A
 * line's own weight would go with its block, so a bold one is wrapped in <strong>.
 */
function lines(el: Element): string[] {
  const blocks = [...el.children].filter((c) => BLOCK_TAGS.has(c.tagName));
  if (!blocks.length) {
    if (!text(el)) return [];
    const weight = el instanceof HTMLElement ? el.style.fontWeight : "";
    const bold = /bold/.test(weight) || px(weight) >= 600 || /\bfont-(semibold|bold|extrabold)\b/.test(el.className);
    return [bold ? `<strong>${el.innerHTML.trim()}</strong>` : el.innerHTML.trim()];
  }
  const out: string[] = [];
  let loose = "";
  for (const node of el.childNodes) {
    if (node instanceof Element && BLOCK_TAGS.has(node.tagName)) {
      if (loose.trim()) out.push(loose.trim());
      loose = "";
      out.push(...lines(node));
    } else {
      loose += node instanceof Element ? node.outerHTML : (node.textContent ?? "");
    }
  }
  if (loose.trim()) out.push(loose.trim());
  return out;
}

/** "POST · /users · Create a user" laid out in a row → one paragraph led by its badge. */
function rewriteBadgeRow(doc: Document, row: HTMLElement) {
  const kids = elementChildren(row);
  const [first, ...rest] = kids;
  if (!first || !rest.length) return false;
  const badge = first.matches("[data-badge]") ? first : first.querySelector(":scope > [data-badge]:only-child");
  if (!(badge instanceof HTMLElement) || text(first) !== text(badge)) return false;
  // Rows of badges only (a tag list) stay as they are.
  if (rest.every((k) => k.matches("[data-badge]"))) return false;

  const p = doc.createElement("p");
  const lead = badge.cloneNode(true) as HTMLElement;
  if (text(lead).length <= MAX_LEAD_CHARS) lead.dataset.lead = "";
  p.append(lead, " ");
  const restLines = rest.flatMap((k) => lines(k));
  p.insertAdjacentHTML("beforeend", restLines.join("<br>"));
  row.replaceWith(p);
  return true;
}

function makeCard(doc: Document, el: HTMLElement, opts: { framed: boolean; tone: CardTone; layout: "stack" | "row" }) {
  const card = doc.createElement("div");
  card.dataset.card = opts.tone;
  card.dataset.layout = opts.layout;
  if (!opts.framed) card.dataset.plain = "";
  if (isCentered(el)) card.dataset.align = "center";
  // Inline runs straight inside a block become their own paragraphs, so the
  // card's content stays block-shaped for the schema.
  let run: HTMLParagraphElement | null = null;
  for (const node of [...el.childNodes]) {
    const isBlock = node instanceof Element && (BLOCK_TAGS.has(node.tagName) || node.matches("[data-card]"));
    if (isBlock) {
      run = null;
      card.append(node);
    } else if ((node.textContent ?? "").trim() || node instanceof HTMLBRElement || (node instanceof Element && node.matches("[data-badge]"))) {
      if (!run) card.append((run = doc.createElement("p")));
      run.append(node);
    }
  }
  el.replaceWith(card);
  return card;
}

const ARROWS: Array<[RegExp, string]> = [[/down/, "↓"], [/up/, "↑"], [/left/, "←"], [/right|arrow|chevron|next/, "→"]];

/** Arrow icons are drawn in SVG, which the schema drops; a flow needs them. */
function arrowsToText(doc: Document) {
  for (const svg of [...doc.body.querySelectorAll("svg")]) {
    const name = `${svg.getAttribute("class") ?? ""} ${svg.getAttribute("aria-label") ?? ""} ${svg.getAttribute("data-icon") ?? ""} ${svg.querySelector("title")?.textContent ?? ""}`.toLowerCase();
    if (!/arrow|chevron/.test(name)) continue;
    const char = ARROWS.find(([re]) => re.test(name))?.[1] ?? "→";
    svg.replaceWith(doc.createTextNode(char));
  }
}

/**
 * The pasted HTML with the shapes above rewritten into the note's own markup.
 * HTML with nothing recognisable comes back unchanged.
 */
export function keepRichPaste(html: string): string {
  if (typeof DOMParser === "undefined" || !/<(div|span)\b/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const all = () => [...doc.body.querySelectorAll<HTMLElement>("*")];
  let changed = false;

  arrowsToText(doc);

  // 1. Badges, innermost first so a pill inside a pill-shaped wrapper is the one kept.
  for (const el of all().reverse()) {
    if (!el.isConnected || !isBadge(el)) continue;
    if (el.querySelector("[data-badge]")) continue;
    el.replaceWith(makeBadge(doc, el));
    changed = true;
  }
  // …and unstyled method names, outermost first so `<span><strong>GET</strong></span>` gives one badge.
  for (const el of all()) {
    if (!el.isConnected || !isMethodWord(el)) continue;
    el.replaceWith(makeBadge(doc, el));
    changed = true;
  }

  // 2. Rows that start with a badge, before cards claim their parts. Unstyled, a
  //    `div` that opens with one is a row too.
  for (const el of all().reverse()) {
    if (!el.isConnected) continue;
    const plainRow = el.tagName === "DIV" && text(el).length <= MAX_STEP_CHARS;
    if ((isRow(el) || plainRow) && rewriteBadgeRow(doc, el)) changed = true;
  }

  // 3. Cards, innermost first so a step box inside a card stays a box of its own.
  for (const el of all().reverse()) {
    if (!el.isConnected || !isCard(el)) continue;
    makeCard(doc, el, { framed: true, tone: cardTone(el), layout: isRow(el) && elementChildren(el).filter((k) => k.matches("[data-card]")).length >= 2 ? "row" : "stack" });
    changed = true;
  }

  // 4. Boxes laid out side by side with nothing framing them: a left-to-right flow.
  for (const el of all().reverse()) {
    if (!el.isConnected || !isRow(el) || el.matches("[data-card]")) continue;
    const kids = elementChildren(el);
    if (kids.filter((k) => k.matches("[data-card]")).length < 2) continue;
    makeCard(doc, el, { framed: false, tone: "neutral", layout: "row" });
    changed = true;
  }

  // 5. Structure only: step boxes in a bare `div` (at least two, and little else
  //    beside them) are a flow; a bare `div` of badge rows is a card.
  for (const el of all().reverse()) {
    if (!el.isConnected || el.tagName !== "DIV" || el.matches("[data-card]") || el.closest("[data-card]")) continue;
    const kids = elementChildren(el);
    const steps = kids.filter(isStep).length;
    if (steps >= 2 && kids.length - steps <= 2) {
      makeFlow(doc, el);
      changed = true;
    } else if (kids.length >= 2 && kids.every((k) => k.matches("p") && k.querySelector(":scope > [data-badge][data-lead]:first-child"))) {
      makeCard(doc, el, { framed: true, tone: "neutral", layout: "stack" });
      changed = true;
    }
  }

  // 6. Any other bare box-only `div` tree (a comparison, title-only layer boxes, a
  //    panel with a list of lines): outermost first, so the whole picture is one card.
  for (const el of all()) {
    if (!el.isConnected || !isDiagramTree(el)) continue;
    el.replaceWith(diagramCard(doc, el, 0));
    changed = true;
  }

  return changed ? doc.body.innerHTML : html;
}
