import { format } from "date-fns";

import { ProfileForm } from "@/components/profile/profile-form";
import { getAiSettings } from "@/lib/ai-settings";
import { getClaudeConnection } from "@/lib/claude-connection";
import { getGmailStatus } from "@/lib/gmail";
import { requireUser } from "@/lib/session";
import { SPRINT_CYCLE_ANCHOR } from "@/lib/sprint";
import { getOrderedListState, getResourceTypeIcons, listPersonOptions, listProjectOptions, listTagUsage } from "@/lib/user-lists";
import { getUserSettings } from "@/lib/user-settings";

export const metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const [{ section }, user] = await Promise.all([searchParams, requireUser()]);
  const [settings, channels, resourceTypes, meetings, projects, people, noteTags, resourceTags, resourceTypeIcons, ai, gmail, claude] = await Promise.all([
    getUserSettings(user.id),
    getOrderedListState(user.id, "FollowUpChannel"),
    getOrderedListState(user.id, "ResourceType"),
    getOrderedListState(user.id, "DefaultMeeting"),
    listProjectOptions(user.id),
    listPersonOptions(user.id),
    listTagUsage(user.id, "NoteTag"),
    listTagUsage(user.id, "ResourceTag"),
    getResourceTypeIcons(user.id),
    getAiSettings(user.id),
    getGmailStatus(user.id),
    getClaudeConnection(user.id),
  ]);

  return (
    <ProfileForm
      email={user.email ?? ""}
      initial={{
        name: settings.name ?? "",
        sprintStartDate: settings.sprintStartKey ?? format(SPRINT_CYCLE_ANCHOR, "yyyy-MM-dd"),
        sprintLengthDays: settings.sprint.days,
        ticketsEnabled: settings.ticketsEnabled,
      }}
      lists={{ channels, resourceTypes, resourceTypeIcons, meetings, projects, people, noteTags, resourceTags }}
      ai={ai}
      gmail={gmail}
      claude={claude}
      initialSection={section}
    />
  );
}
