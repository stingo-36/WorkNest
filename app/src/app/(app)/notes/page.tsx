import { cookies } from "next/headers";

import { NoteLibrary } from "@/components/notes/NoteLibrary";
import { noteAccent, noteCover } from "@/lib/note-colors";
import { listNotes } from "@/lib/note-store";
import { LAST_PAGE_COOKIE } from "@/lib/notes";
import { requireUserId } from "@/lib/session";

export const metadata = { title: "Notes" };

export default async function NotesPage() {
  const userId = await requireUserId();
  const [notes, jar] = await Promise.all([listNotes(userId), cookies()]);

  // Only ever matched against this user's own notebooks, so a stale or edited cookie finds nothing.
  const [lastNoteId, lastPageId] = jar.get(LAST_PAGE_COOKIE)?.value.split(".") ?? [];

  return (
    <NoteLibrary
      last={lastNoteId && lastPageId ? { noteId: lastNoteId, pageId: lastPageId } : null}
      notes={notes.map((note) => {
        const accent = noteAccent(note.iconName, note.id);
        return {
          id: note.id,
          title: note.title,
          description: note.description,
          iconName: note.iconName,
          iconLibrary: note.iconLibrary,
          accent,
          cover: noteCover(accent),
          favorite: note.favorite,
          shared: note.sharedAt !== null,
          sections: note.sections,
          updatedLabel: note.updatedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        };
      })}
    />
  );
}
