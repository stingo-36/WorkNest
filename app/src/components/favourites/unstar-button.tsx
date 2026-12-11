"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { toggleResourceFavorite } from "@/actions/content";
import { setFollowUpPinned } from "@/actions/follow-ups";
import { toggleNoteFavorite } from "@/actions/notes";
import { toast } from "@/components/ui/toast";

type Kind = "entry" | "notebook" | "resource";

/** Sets one thing's star. A notebook's action flips it, so it is only called to change it. */
async function setStar(kind: Kind, id: string, on: boolean) {
  if (kind === "entry") return (await setFollowUpPinned({ followUpId: id, pinned: on })).ok;
  if (kind === "resource") return (await toggleResourceFavorite({ resourceId: id, favorite: on })).ok;
  const form = new FormData();
  form.set("id", id);
  await toggleNoteFavorite(form);
  return true;
}

/** The star on a favourite: press to remove it from this page, with Undo in the toast. */
export function UnstarButton({ kind, id, title }: { kind: Kind; id: string; title: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function change(on: boolean) {
    const ok = await setStar(kind, id, on).catch(() => false);
    if (!ok) { toast.error("Could not change the star. Try again."); return; }
    router.refresh();
    if (on) toast.success("Back in favourites");
    else toast("Removed from favourites", { action: { label: "Undo", onClick: () => void change(true) } });
  }

  return (
    <button type="button" disabled={pending} aria-label={`Remove ${title} from favourites`} title="Remove from favourites" onClick={() => startTransition(() => change(false))} className="fv-star">
      <Star aria-hidden="true" />
    </button>
  );
}
