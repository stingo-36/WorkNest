import { addNoteArtifact } from "@/lib/note-artifact-store";
import { MAX_ARTIFACT_BYTES } from "@/lib/note-artifacts";
import { parseOrFail } from "@/lib/result";
import { getCurrentUser } from "@/lib/session";
import { noteArtifactSchema } from "@/lib/validation";

/**
 * Add an HTML page to Notes (multipart: `file`, `title`). A route handler rather
 * than a server action: actions cap bodies at 1 MB. The page that uses it stores
 * the returned id when the note is saved.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Expected a file upload" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "Choose an HTML file" }, { status: 400 });
  if (file.size > MAX_ARTIFACT_BYTES) return Response.json({ error: "That file is larger than 4 MB" }, { status: 413 });

  // Postgres text can't hold NUL bytes; HTML never needs them.
  const parsed = parseOrFail(noteArtifactSchema, { title: form.get("title"), html: (await file.text()).replaceAll("\0", "") });
  if (!parsed.ok) return Response.json({ error: Object.values(parsed.error.fields ?? {})[0] ?? parsed.error.message }, { status: 400 });

  return Response.json({ artifact: await addNoteArtifact(user.id, parsed.data) });
}
