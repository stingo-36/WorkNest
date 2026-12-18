/**
 * A study subject's colour (Study timeline, 2026-12-18). Shared (client + server).
 *
 * Like a notebook's colour (lib/note-colors.ts) these are data, not UI tokens: the
 * page only uses them through `--st` on the subject (dots, progress, the band's
 * tint mixed into the surface), so text always stays the page's own ink. The hues
 * are the deepened homepage ones, plus a green; all clear 3:1 on white as marks.
 */
export const STUDY_COLORS = [
  { key: "blue", label: "Blue", hex: "#4562c9" },
  { key: "rose", label: "Rose", hex: "#b8395f" },
  { key: "amber", label: "Amber", hex: "#9a560f" },
  { key: "green", label: "Green", hex: "#2f7a4f" },
  { key: "indigo", label: "Indigo", hex: "#3a52a8" },
  { key: "ink", label: "Ink", hex: "#2a2c3f" },
] as const;

export type StudyColorKey = (typeof STUDY_COLORS)[number]["key"];

export const STUDY_COLOR_KEYS = STUDY_COLORS.map((c) => c.key) as [StudyColorKey, ...StudyColorKey[]];

/** The hex for a stored key; an unknown key (renamed palette) falls back to blue. */
export function studyColorHex(key: string): string {
  return STUDY_COLORS.find((c) => c.key === key)?.hex ?? STUDY_COLORS[0].hex;
}
