/** Client view models for /whiteboard (dates as ISO strings). */

export type TicketChoice = { id: string; ticketId: string; title: string };

export type BoardSummary = {
  id: string;
  title: string;
  template: string;
  /** SVG text of the board picture, or null before the first drawing. */
  preview: string | null;
  updatedAt: string;
  ticket: TicketChoice | null;
};

/** What Excalidraw's scene is saved as (see `whiteboardSceneSchema`). */
export type SavedScene = {
  elements: Record<string, unknown>[];
  appState: Record<string, unknown>;
  files: Record<string, Record<string, unknown>>;
};
