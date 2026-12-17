/**
 * Extracts Drupal project resources from Drupal Module Watch and the older
 * Module Discovery & Release Updates digest. Pure — no I/O.
 *
 * Module Watch uses one heading per module card, or (since 2026-12-17) one
 * table cell per module that opens with a bold project link. The older digest
 * uses labeled lines, with "Module of the Day" marking a module already in the list.
 */

export type DigestModule = {
  title: string;
  /** https://www.drupal.org/project/<machine_name> */
  url: string;
  description: string;
  moduleOfTheDay: boolean;
};

const PROJECT_URL = /https?:\/\/(?:www\.)?drupal\.org\/project\/([a-z0-9_]+)/i;
const PROJECT_PAGE = /https?:\/\/(?:www\.)?drupal\.org\/project\/([a-z0-9_]+)\/?(?=$|[\s)\]?#])/i;
const PROJECT_LABEL = /^(?:view on drupal\.org|drupal\.org project|project page)\b/i;
const STANDALONE_LINK = /^(?:\[[^\]]*\]\(https?:\/\/[^)\s]+\)|https?:\/\/\S+)$/i;
const LINK = /\[([^\]]*)\]\(([^)\s]+)\)/g;

function decodeCodePoint(entity: string, value: string, radix: number) {
  const code = Number.parseInt(value, radix);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
}

function decodeEntities(text: string) {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&#(\d+);/g, (entity, code: string) => decodeCodePoint(entity, code, 10))
    .replace(/&#x([0-9a-f]+);/gi, (entity, code: string) => decodeCodePoint(entity, code, 16));
}

/** HTML → trimmed, non-empty lines; `<a href>` becomes `[text](href)`. */
export function htmlToLines(html: string): string[] {
  const text = html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => `[${inner.replace(/<[^>]+>/g, "").trim()}](${href})`)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|h[1-6]|li|ul|ol|tr|table|section|header|footer|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Drops the markdown link syntax, keeping the text. */
const plain = (line: string) => line.replace(LINK, "$1").trim();

function projectUrl(line: string, pattern = PROJECT_URL): string | null {
  for (const match of line.matchAll(LINK)) {
    const project = match[2].match(pattern);
    if (project) return `https://www.drupal.org/project/${project[1].toLowerCase()}`;
  }
  const bare = line.match(pattern);
  return bare ? `https://www.drupal.org/project/${bare[1].toLowerCase()}` : null;
}

/** "MCP Tools — 1.0.0-beta50", "Views Block View Mode 1.0.0" or "X (Stable)" → the module name. */
function moduleTitle(heading: string) {
  return plain(htmlToLines(heading).join(" "))
    .replace(/\s+[—–-]\s+v?\d+\.[\dx].*$/i, "")
    .replace(/\s+\((?:stable|alpha|beta|rc|release candidate)\)$/i, "")
    .replace(/\s+v?(?:\d+\.x-)?\d+\.\d[\w.-]*$/i, "");
}

/** Table layout: `<td><strong><a href=project>Name 1.0.0</a></strong><br>metadata<p>description</p></td>`. */
function parseModuleWatchTable(html: string, modules: Map<string, DigestModule>) {
  const cells = html.matchAll(/<td\b[^>]*>\s*<strong\b[^>]*>\s*<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/strong>([\s\S]*?)<\/td\s*>/gi);
  for (const [, href, heading, body] of cells) {
    // Section headings are bold too, but never open with a project link.
    const url = projectUrl(href, PROJECT_PAGE);
    const title = moduleTitle(heading);
    if (!title || !url || modules.has(url)) continue;
    // As in heading cards, the body starts with the release metadata.
    const description = plain(htmlToLines(body).slice(1).join(" "));
    modules.set(url, { title, url, description, moduleOfTheDay: false });
  }
}

function parseModuleWatch(html: string): DigestModule[] {
  const modules = new Map<string, DigestModule>();
  const cards = html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3\s*>([\s\S]*?)(?=<(?:h[1-3]|hr)\b|$)/gi);

  for (const [, heading, body] of cards) {
    const title = moduleTitle(heading);
    const lines = htmlToLines(body);
    // Digests use several labels and sometimes display the URL itself. Limit
    // candidates to project pages within this card, so release notes don't win.
    const projects = lines.map((line) => projectUrl(line, PROJECT_PAGE));
    const labeledIndex = lines.findIndex((line, index) => projects[index] && PROJECT_LABEL.test(plain(line)));
    const linkIndex = labeledIndex < 0
      ? lines.findIndex((line, index) => projects[index] && STANDALONE_LINK.test(line))
      : labeledIndex;
    const url = projects[linkIndex];
    if (!title || !url || modules.has(url)) continue;

    const beforeLink = lines.slice(0, linkIndex);
    const releaseNotesIndex = beforeLink.findIndex((line) => /^what['’]s new\?/i.test(plain(line)));
    const intro = releaseNotesIndex < 0 ? beforeLink : beforeLink.slice(0, releaseNotesIndex);
    const descriptionIndex = intro.findIndex((line) => /^what does it do\?/i.test(plain(line)));
    // When there's no description label, the body starts with the release metadata.
    const introduction = plain(intro.slice(descriptionIndex < 0 ? 1 : descriptionIndex).join(" "))
      .replace(/^what does it do\?\s*/i, "");
    // Some issues put the project link above the description.
    const fallback = lines.slice(linkIndex + 1)
      .map((line) => line.replace(/^what does it do\?\s*/i, ""))
      .find((line) => line && !line.startsWith("[") && !/^what['’]s new\?/i.test(line));
    const description = introduction || plain(fallback ?? "");
    modules.set(url, { title, url, description, moduleOfTheDay: false });
  }

  if (!modules.size) parseModuleWatchTable(html, modules);
  return [...modules.values()];
}

export function parseDrupalDigest(html: string, subject = ""): DigestModule[] {
  if (/^Drupal Module Watch\b/i.test(subject.trim())) return parseModuleWatch(html);

  const lines = htmlToLines(html);
  const modules: DigestModule[] = [];

  for (let i = 1; i < lines.length; i++) {
    if (!/^status\s*:/i.test(lines[i])) continue;
    // "Islandora — Digital Asset Management" → "Islandora": the part before the dash is the name.
    const title = plain(lines[i - 1]).split(/\s+[—–]\s+/)[0].trim();
    let url: string | null = null;
    let description = "";
    for (let j = i + 1; j < lines.length && !/^status\s*:/i.test(lines[j]); j++) {
      if (!url && /^link\s*:/i.test(lines[j])) url = projectUrl(lines[j]);
      const ask = lines[j].match(/^what does it do\?\s*(.*)$/i);
      if (ask && !description) description = plain(ask[1] || lines[j + 1] || "");
      // The next module's heading sits right above its "Status:" — stop before it.
      if (j + 1 < lines.length && /^status\s*:/i.test(lines[j + 1])) break;
    }
    if (!title || !url || modules.some((module) => module.url === url)) continue;
    modules.push({ title, url, description, moduleOfTheDay: false });
  }

  // "Module of the Day" names one module already listed — star it.
  const motd = lines.findIndex((line) => /module of the day/i.test(line));
  if (motd >= 0) {
    for (const line of lines.slice(motd + 1, motd + 4)) {
      const url = projectUrl(line);
      const match = url && modules.find((module) => module.url === url);
      if (match) { match.moduleOfTheDay = true; break; }
    }
  }
  return modules;
}
