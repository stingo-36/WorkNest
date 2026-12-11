import { getNoteArtifact } from "@/lib/note-artifact-store";
import { artifactResponse } from "@/lib/note-artifacts";
import { getCurrentUser } from "@/lib/session";

/** Show one saved artifact. Only the owner can open it; a public link has its own route (`api/shared-notes`). */
export async function GET(_request: Request, { params }: { params: Promise<{ artifactId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const { artifactId } = await params;
  const artifact = await getNoteArtifact(user.id, artifactId);
  if (!artifact) return new Response("This artifact is no longer here.", { status: 404 });

  return artifactResponse(artifact.html);
}
