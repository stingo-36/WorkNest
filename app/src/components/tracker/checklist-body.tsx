"use client";

import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { tickPersonalTodo } from "@/actions/follow-ups";
import { splitSticky, type TrackerEntry } from "@/components/tracker/kit";
import { toast } from "@/components/ui/toast";
import { parseChecklist } from "@/lib/checklist";

/**
 * A personal to-do's body: plain lines, and items you tick where they stand (in the
 * row and in the opened to-do). `limit` shows the first few, with a button for the rest.
 */
export function ChecklistBody({ entry, limit = Infinity, onOpen }: { entry: TrackerEntry; limit?: number; onOpen?: () => void }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // A tick shows at once; the saved text takes over when it arrives.
  const [ticks, setTicks] = useState<Record<number, boolean>>({});
  const [seen, setSeen] = useState(entry.subject);
  let count = 0;
  const all = parseChecklist(splitSticky(entry.subject).body)
    .map((block) => ({ ...block, index: block.checked === null ? -1 : count++ }))
    .filter((block) => block.text.trim() || block.checked !== null);
  if (seen !== entry.subject) {
    setSeen(entry.subject);
    setTicks(Object.fromEntries(all.filter((b) => b.index in ticks && ticks[b.index] !== b.checked).map((b) => [b.index, ticks[b.index]])));
  }
  if (!all.length) return null;

  const isDone = (block: (typeof all)[number]) => ticks[block.index] ?? Boolean(block.checked);
  const done = all.filter((block) => block.index >= 0 && isDone(block)).length;
  const shown = all.slice(0, limit);

  function tick(index: number, text: string, next: boolean) {
    setTicks((current) => ({ ...current, [index]: next }));
    startTransition(async () => {
      const result = await tickPersonalTodo({ followUpId: entry.id, index, line: text.split("\n")[0], done: next });
      if (!result.ok) {
        setTicks((current) => Object.fromEntries(Object.entries(current).filter(([key]) => Number(key) !== index)));
        toast.error(result.error.message);
      }
      router.refresh();
    });
  }

  return (
    <div className="todo-lines">
      {shown.map((block, at) => {
        if (block.index < 0) return <p key={at}>{block.text}</p>;
        const on = isDone(block);
        return (
          <button key={at} type="button" role="checkbox" aria-checked={on} onClick={() => tick(block.index, block.text, !on)} className="todo-tick">
            <span aria-hidden="true">{on ? <Check strokeWidth={3} /> : null}</span>
            <span>{block.text}</span>
          </button>
        );
      })}
      {count || all.length > limit ? (
        <p className="todo-count">
          {count ? <span>{done} of {count} done</span> : null}
          {all.length > limit ? <button type="button" onClick={onOpen}>Show {all.length - limit} more</button> : null}
        </p>
      ) : null}
    </div>
  );
}
