import { ContributionsBoard } from "@/components/contributions/contributions-board";
import { listContributions } from "@/lib/contributions";
import { getDrupalAccount } from "@/lib/drupal-check";
import { getMacConnection } from "@/lib/mac-check";
import { requireUserId } from "@/lib/session";

export const metadata = { title: "Contributions" };

export default async function ContributionsPage() {
  const userId = await requireUserId();
  const [rows, mac, drupal] = await Promise.all([listContributions(userId), getMacConnection(userId), getDrupalAccount(userId)]);
  return <ContributionsBoard rows={rows} mac={mac} drupal={drupal} />;
}
