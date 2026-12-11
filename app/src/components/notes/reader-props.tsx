import { FileText } from "lucide-react";

import { NoteIcon } from "@/components/notes/NoteIcon";
import { isLightColor, noteAccent, noteCover } from "@/lib/note-colors";
import type { NoteDetail } from "@/lib/notes";

/** What `NoteReader` needs from a note, for its own page and its public link. */
export function readerProps(note: NoteDetail) {
  const accent = noteAccent(note.iconName, note.id);
  return {
    note: {
      id: note.id,
      title: note.title,
      description: note.description,
      favorite: note.favorite,
      updatedLabel: note.updatedAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
    },
    icon: (
      <NoteIcon
        icon={note.iconLibrary && note.iconName ? { library: note.iconLibrary, name: note.iconName } : null}
        className="size-7"
        fallback={<FileText className="size-7" />}
      />
    ),
    cover: noteCover(accent),
    // Pale brand colours (JS yellow) need darkening to read as an icon or label on white.
    iconColor: isLightColor(accent) ? `color-mix(in srgb, ${accent} 65%, var(--c-text))` : accent,
    sections: note.sections.map((section) => ({
      id: section.id,
      title: section.title,
      pages: section.pages.map((page) => ({ id: page.id, title: page.title, content: page.content })),
    })),
  };
}
