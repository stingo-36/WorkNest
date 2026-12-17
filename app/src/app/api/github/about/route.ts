import { readAbout } from "@/lib/github";
import { getCurrentUser } from "@/lib/session";
import { readAboutSchema } from "@/lib/validation";

// Connecting, listing the top folder and reading the README may each take 20 s (lib/github.ts).
export const maxDuration = 60;

/**
 * Repositories → "Project description": `?owner=…&repoId=…` → `{ state, about }`.
 * A route handler, not a server action (2026-12-17): Next runs actions one at a time,
 * so a README read waited behind Refresh and every README asked for before it, and
 * the page stayed on "Reading the README…".
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  const search = new URL(request.url).searchParams;
  const parsed = readAboutSchema.safeParse({ owner: search.get("owner"), repoId: Number(search.get("repoId")) });
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });

  const about = await readAbout(user.id, parsed.data.owner, parsed.data.repoId);
  if (!about) return Response.json({ error: "Couldn't read the README just now" }, { status: 502 });
  return Response.json(about, { headers: { "Cache-Control": "private, no-store" } });
}
