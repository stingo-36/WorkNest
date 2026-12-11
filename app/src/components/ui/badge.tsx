import * as React from "react";

import { cn } from "@/components/cn";

/**
 * A ticket key like `ASU-1234`. Mono, 13px, weight 500 — everywhere, without
 * exception (design.md §10).
 */
export function TicketId({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn("font-mono text-sm font-medium text-text", className)}
      {...props}
    >
      {children}
    </span>
  );
}
