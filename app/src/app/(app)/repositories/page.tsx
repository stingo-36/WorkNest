import "./repositories.css";

import { RepositoriesBoard } from "@/components/repositories/repositories-board";
import { getGithub } from "@/lib/github";
import { requireUserId } from "@/lib/session";

export const metadata = { title: "Repositories" };

export default async function RepositoriesPage() {
  const userId = await requireUserId();
  const { connections, repos } = await getGithub(userId);
  return <RepositoriesBoard connections={connections} repos={repos} now={new Date().toISOString()} />;
}
