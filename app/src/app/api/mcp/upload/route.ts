import { verifyUploadPass } from "@/lib/claude-connection";
import { saveForClaude } from "@/lib/claude-tools";
import { MAX_ARTIFACT_BYTES } from "@/lib/note-artifacts";

/**
 * Takes one artifact file from Claude Code, as plain bytes. The pass from the
 * `save_artifact` tool says whose it is and where it goes. Answers in plain text,
 * since Claude reads it off the command's output.
 */
export async function POST(request: Request) {
  const say = (message: string, status: number) => new Response(`${message}\n`, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const pass = await verifyUploadPass(request);
  if (!pass) return say("Not saved: this command has expired. Call save_artifact again for a new one.", 401);
  if (Number(request.headers.get("content-length")) > MAX_ARTIFACT_BYTES) return say("Not saved: the file is larger than 4 MB.", 413);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_ARTIFACT_BYTES) return say("Not saved: the file is larger than 4 MB.", 413);

  const saved = await saveForClaude(pass.caller, pass.to, new TextDecoder().decode(bytes), new URL(request.url).origin);
  return saved.ok ? say(saved.message, 200) : say(`Not saved: ${saved.message}`, 400);
}
