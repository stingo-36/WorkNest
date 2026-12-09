import { createMcpHandler } from "@modelcontextprotocol/server";

import { verifyClaudeToken } from "@/lib/claude-connection";
import { createClaudeServer } from "@/lib/claude-tools";

/**
 * Where Claude connects (MCP over HTTP). Every request carries the token from
 * Profile → Claude, and is answered on its own: no sessions are kept.
 */
async function handle(request: Request) {
  const caller = await verifyClaudeToken(request);
  if (!caller) {
    return Response.json(
      { error: "This WorkNest token is wrong or has ended. Make a new one in WorkNest under Profile, Claude." },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } },
    );
  }
  const { origin } = new URL(request.url);
  return createMcpHandler(() => createClaudeServer(caller, origin)).fetch(request);
}

export { handle as GET, handle as POST, handle as DELETE };
