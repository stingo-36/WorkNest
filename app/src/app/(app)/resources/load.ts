import "server-only";

import { after } from "next/server";

import { listResources } from "@/lib/content";
import { getGmailStatus, latestGmailImport, syncGmail } from "@/lib/gmail";
import { requireUserId } from "@/lib/session";
import { getOrderedList, getResourceTypeIcons, getSavedTags } from "@/lib/user-lists";

/** What both Resources pages show: the whole library (tabs and search cover every folder), lists and the Gmail line. */
export async function loadLibrary() {
  const userId = await requireUserId();
  const [resources, types, typeIcons, savedTags, gmail] = await Promise.all([
    listResources(userId, undefined, undefined, 1000),
    getOrderedList(userId, "ResourceType"),
    getResourceTypeIcons(userId),
    getSavedTags(userId, "ResourceTag"),
    getGmailStatus(userId),
  ]);
  // Gmail import runs after the page is sent (at most every six hours), so the page
  // never waits on Google; what it adds shows on the next visit.
  if (gmail.email) after(() => syncGmail(userId, { onlyIfStale: true }).catch(() => undefined));

  return {
    resources: resources.map((resource) => ({
      ...resource,
      createdAt: resource.createdAt.toISOString(),
      updatedAt: resource.updatedAt.toISOString(),
      sourceEmailDate: resource.sourceEmailDate?.toISOString() ?? null,
    })),
    types,
    typeIcons,
    savedTags,
    gmail: gmail.email
      ? { type: gmail.resourceType, label: gmail.label, lastSyncAt: gmail.lastSyncAt, latest: await latestGmailImport(userId) }
      : null,
  };
}
