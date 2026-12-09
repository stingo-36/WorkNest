import { getNoteArtifact } from "@/lib/note-artifact-store";
import { ARTIFACT_SANDBOX, prepareArtifact } from "@/lib/note-artifacts";
import { getCurrentUser } from "@/lib/session";

/**
 * Show one saved artifact. Only the owner can open it.
 *
 * This is the one place WorkNest serves user-supplied HTML as a page, so the
 * `sandbox` policy is sent with the file itself: even opened directly in a tab,
 * not just in our iframe, its scripts can't act as WorkNest.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ artifactId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const { artifactId } = await params;
  const artifact = await getNoteArtifact(user.id, artifactId);
  if (!artifact) return new Response("This artifact is no longer here.", { status: 404 });

  return new Response(prepareArtifact(artifact.html), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `sandbox ${ARTIFACT_SANDBOX}; frame-ancestors 'self'`,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, no-cache",
    },
  });
}
