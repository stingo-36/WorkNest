import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/session";
import { whiteboardSceneSchema } from "@/lib/validation";
import { MAX_WHITEBOARD_BYTES, saveWhiteboardScene } from "@/lib/whiteboards";

/**
 * Save a board's drawing (the editor's autosave). A route handler rather than a
 * server action: actions cap bodies at 1 MB, and pasted images pass that quickly.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ whiteboardId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_WHITEBOARD_BYTES) return tooBig();

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_WHITEBOARD_BYTES) return tooBig();

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Expected a board" }, { status: 400 });
  }
  const parsed = whiteboardSceneSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "This board could not be read" }, { status: 400 });

  const { whiteboardId } = await params;
  const saved = await saveWhiteboardScene(user.id, whiteboardId, parsed.data.scene, parsed.data.preview);
  if (!saved) return Response.json({ error: "Board not found" }, { status: 404 });

  revalidatePath("/whiteboard");
  return Response.json({ ok: true });
}

function tooBig() {
  return Response.json({ error: "This board is over 4 MB, mostly from pictures. Remove some to keep saving." }, { status: 413 });
}
