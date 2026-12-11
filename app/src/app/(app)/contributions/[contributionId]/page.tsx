import { notFound } from "next/navigation";

import { ContributionDetails } from "@/components/contributions/contribution-details";
import { getContribution } from "@/lib/contributions";
import { requireUserId } from "@/lib/session";

export const metadata = { title: "Contribution" };

export default async function ContributionPage({ params }: { params: Promise<{ contributionId: string }> }) {
  const [{ contributionId }, userId] = await Promise.all([params, requireUserId()]);
  const contribution = await getContribution(userId, contributionId);
  if (!contribution) notFound();
  return <ContributionDetails key={contribution.id} contribution={contribution} />;
}
