import { createNote } from "@/actions/notes";
import { NoteForm } from "@/components/notes/NoteForm";

export const metadata = { title: "New notebook" };

export default function NewNotePage() {
  return <NoteForm action={createNote} heading="New notebook" />;
}
