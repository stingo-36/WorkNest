import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { NoteReader } from "@/components/notes/NoteReader";
import { readerProps } from "@/components/notes/reader-props";
import { getSharedNote } from "@/lib/note-store";

/** Read every time, so turning a link off works at once. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

const load = cache(getSharedNote);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const note = await load((await params).token);
  return {
    title: note?.title ?? "Notebook not found",
    description: note?.description ?? "A notebook shared from WorkNest.",
    // For people who have the link, not for search engines; and the link isn't passed on to sites opened from it.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/**
 * A notebook behind its public link: the same reader, without anything that
 * needs an account. `data-look` / `data-area` bring the Notes palette, as the
 * sidebar does inside the app.
 */
export default async function SharedNotePage({ params }: Props) {
  const { token } = await params;
  const note = await load(token);
  if (!note) notFound();

  return (
    <div className="app-shell nt-shared flex min-h-dvh w-full min-w-0 flex-col overflow-x-clip bg-bg text-text">
      <header data-look="graphite" data-area="notes" className="app-topbar">
        <Link href="/" className="app-brand">
          <span className="app-mark" aria-hidden="true">W</span>
          WorkNest
        </Link>
        <p className="ml-auto text-sm text-sidebar-muted">Shared notebook</p>
      </header>
      <main id="main" className="min-w-0 flex-1 overflow-x-clip px-4 md:px-6 lg:px-10">
        <div className="mx-auto w-full max-w-[75rem]">
          <NoteReader {...readerProps(note)} sharedToken={token} />
        </div>
      </main>
    </div>
  );
}
