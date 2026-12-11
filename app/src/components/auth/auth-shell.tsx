import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Login / register frame (2026-12-10, Graphite and ice): the form on the left and,
 * from 1024px, one coloured block on the right with the owner's character. Sign-in
 * is pink, registration blue and lists what you get.
 */
const PERKS = ["Daily work logs", "To-dos and follow-ups", "Tickets and their history", "Notebooks and resources"];

export function AuthShell({ variant, children }: { variant: "login" | "register"; children: ReactNode }) {
  return (
    <div className={`auth-shell auth-shell-${variant}`}>
      <div className="auth-side">
        <header className="auth-header">
          <Link href="/" className="auth-brand" aria-label="WorkNest home">
            <span className="auth-mark" aria-hidden="true">W</span>
            WorkNest
          </Link>
        </header>
        <main id="main-content" className="auth-layout">
          <div className="auth-form">{children}</div>
        </main>
      </div>
      <aside className="auth-block" aria-label={variant === "register" ? "What you get" : undefined} aria-hidden={variant === "login" || undefined}>
        {variant === "register" ? (
          <>
            <p className="auth-block-title">One place for all of it.</p>
            <ul className="auth-perks">{PERKS.map((perk) => <li key={perk}>{perk}</li>)}</ul>
            <p className="auth-note">Your records are visible only to you.</p>
          </>
        ) : <p className="auth-block-title">Keep it all in one place.</p>}
        {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own static cut-out */}
        <img src={`/home/auth-${variant}.webp`} alt="" draggable={false} />
      </aside>
    </div>
  );
}
