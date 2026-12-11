import { notFound } from "next/navigation";

import { updateNote } from "@/actions/notes";
import { NoteForm } from "@/components/notes/NoteForm";
import { getNote } from "@/lib/note-store";
import { requireUserId } from "@/lib/session";

export const metadata = { title: "Edit note" };

export default async function EditNotePage({
  params,
}: {
  params: Promise<{ noteId: string }>;
}) {
  const { noteId } = await params;
  const userId = await requireUserId();
  // Taken before the read: a page added in between is then kept, not removed, on save.
  const openedAt = new Date().toISOString();
  const note = await getNote(userId, noteId);
  if (!note) notFound();

  return (
    <NoteForm
      action={updateNote}
      heading={`Edit ${note.title}`}
      defaults={{
        id: note.id,
        openedAt,
        title: note.title,
        description: note.description,
        iconName: note.iconName,
        iconLibrary: note.iconLibrary,
        sections: note.sections,
      }}
    />
  );
}
