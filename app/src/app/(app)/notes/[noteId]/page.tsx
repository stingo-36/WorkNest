import { notFound } from "next/navigation";

import { NoteReader } from "@/components/notes/NoteReader";
import { readerProps } from "@/components/notes/reader-props";
import { getNote, getShareToken } from "@/lib/note-store";
import { requireUserId } from "@/lib/session";

export const metadata = { title: "Note" };

export default async function NotePage({ params }: { params: Promise<{ noteId: string }> }) {
  const { noteId } = await params;
  const userId = await requireUserId();
  const [note, shareToken] = await Promise.all([getNote(userId, noteId), getShareToken(userId, noteId)]);
  if (!note) notFound();

  return <NoteReader {...readerProps(note)} shareToken={shareToken} />;
}
