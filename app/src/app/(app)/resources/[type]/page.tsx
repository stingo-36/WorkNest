import { notFound } from "next/navigation";

import { ResourceLibrary } from "@/components/resources/resource-library";
import { STARRED_KEY, orderTypes, resourceTypeKey, typeMeta } from "@/lib/resource-types";

import { loadLibrary } from "../load";

type Props = { params: Promise<{ type: string }> };

export async function generateMetadata({ params }: Props) {
  const { type } = await params;
  // The slug is lower-case ("drupal"); capitalise it for the tab.
  const name = decodeURIComponent(type);
  return { title: `${typeMeta(name.charAt(0).toUpperCase() + name.slice(1)).plural} · Resources` };
}

/** One open folder. The slug is the type's key, so "Website" and "Websites" land on one page; `starred` is every starred resource. */
export default async function ResourceTypePage({ params }: Props) {
  const [{ type: slug }, library] = await Promise.all([params, loadLibrary()]);
  const key = decodeURIComponent(slug).toLowerCase();
  const known = orderTypes(library.types, library.resources).some((type) => resourceTypeKey(type) === key);
  if (!known && key !== STARRED_KEY) notFound();
  return <ResourceLibrary {...library} open={key} />;
}
