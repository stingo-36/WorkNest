import { getSharedArtifact } from "@/lib/note-artifact-store";
import { artifactResponse } from "@/lib/note-artifacts";

/** An artifact inside a notebook that has a public link. No session: the link's secret is the permission. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string; artifactId: string }> }) {
  const { token, artifactId } = await params;
  const artifact = await getSharedArtifact(token, artifactId);
  return artifact ? artifactResponse(artifact.html) : new Response("This artifact is no longer here.", { status: 404 });
}
