import { ResourceLibrary } from "@/components/resources/resource-library";

import { loadLibrary } from "./load";

export const metadata = { title: "Resources" };

export default async function ResourcesPage() {
  return <ResourceLibrary {...await loadLibrary()} open={null} />;
}
