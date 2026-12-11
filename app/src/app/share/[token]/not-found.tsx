import Link from "next/link";

/** A public link that was turned off, or never existed. The two look the same on purpose. */
export default function SharedNoteNotFound() {
  return (
    <div className="app-shell nt-shared flex min-h-dvh w-full min-w-0 flex-col bg-bg text-text">
      <header data-look="graphite" data-area="notes" className="app-topbar">
        <Link href="/" className="app-brand">
          <span className="app-mark" aria-hidden="true">W</span>
          WorkNest
        </Link>
      </header>
      <main id="main" className="grid flex-1 place-items-center px-4">
        <div className="max-w-[26rem] py-16 text-center">
          <h1 className="page-title">This link isn&apos;t working</h1>
          <p className="mt-3 text-base text-text-muted">The notebook may be private now, or the link may be incomplete. Ask the person who sent it for a new one.</p>
        </div>
      </main>
    </div>
  );
}
