"use client";

import { Check, Database, GitBranch, LayoutTemplate, Route, Server, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { createWhiteboard, updateWhiteboard } from "@/actions/whiteboards";
import { cn } from "@/components/cn";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { WHITEBOARD_TEMPLATES, type WhiteboardTemplateKey } from "@/lib/whiteboard-templates";

import type { TicketChoice } from "./types";

const TEMPLATE_ICONS: Record<WhiteboardTemplateKey, typeof Square> = {
  blank: Square,
  architecture: Server,
  flowchart: GitBranch,
  retro: LayoutTemplate,
  journey: Route,
  database: Database,
};

/** "No ticket" plus the user's tickets; nothing when Tickets is switched off. */
function TicketField({ id, tickets, value, onChange, error }: { id: string; tickets: TicketChoice[] | null; value: string; onChange: (v: string) => void; error?: string }) {
  if (!tickets) return null;
  return (
    <Field label="Ticket" htmlFor={id} hint="Optional. The board shows on its card in the list." error={error}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">No ticket</option>
        {tickets.map((t) => (
          <option key={t.id} value={t.id}>{`${t.ticketId} · ${t.title}`}</option>
        ))}
      </Select>
    </Field>
  );
}

/** "Start a board": a name, a starting layout and an optional ticket. Opens the new board. */
export function NewBoardDialog({ open, onClose, tickets }: { open: boolean; onClose: () => void; tickets: TicketChoice[] | null }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState<WhiteboardTemplateKey>("blank");
  const [ticketId, setTicketId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    start(async () => {
      const result = await createWhiteboard({ title, template, ticketId: ticketId || null });
      if (!result.ok) {
        setErrors(result.error.fields ?? { _form: result.error.message });
        return;
      }
      router.push(`/whiteboard/${result.data.id}`);
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Start a board"
      size="lg"
      sheetOnPhone
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="wb-new" loading={pending}>Create board</Button>
        </>
      }
    >
      <form id="wb-new" onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Name" htmlFor="wb-new-title" error={errors.title} required>
          <Input id="wb-new-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Checkout flow" maxLength={120} autoFocus />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold text-text">Start from</legend>
          <div className="wb-templates">
            {WHITEBOARD_TEMPLATES.map((t) => {
              const Icon = TEMPLATE_ICONS[t.key];
              const on = template === t.key;
              return (
                <label key={t.key} className={cn("wb-template", on && "is-on")}>
                  <input type="radio" name="template" value={t.key} checked={on} onChange={() => setTemplate(t.key)} className="sr-only" />
                  <span className="wb-template-icon" aria-hidden="true"><Icon /></span>
                  <span className="min-w-0">
                    <b>{t.name}</b>
                    <span>{t.description}</span>
                  </span>
                  {on ? <Check className="wb-template-tick" aria-hidden="true" /> : null}
                </label>
              );
            })}
          </div>
        </fieldset>
        <TicketField id="wb-new-ticket" tickets={tickets} value={ticketId} onChange={setTicketId} error={errors.ticketId} />
        <FormError>{errors._form}</FormError>
      </form>
    </Modal>
  );
}

/** Rename a board or change its ticket. */
export function BoardDetailsDialog({
  board,
  onClose,
  tickets,
}: {
  board: { id: string; title: string; ticket: TicketChoice | null } | null;
  onClose: () => void;
  tickets: TicketChoice[] | null;
}) {
  return board ? <DetailsForm key={board.id} board={board} onClose={onClose} tickets={tickets} /> : null;
}

function DetailsForm({ board, onClose, tickets }: { board: { id: string; title: string; ticket: TicketChoice | null }; onClose: () => void; tickets: TicketChoice[] | null }) {
  const router = useRouter();
  const [title, setTitle] = useState(board.title);
  const [ticketId, setTicketId] = useState(board.ticket?.id ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    start(async () => {
      const result = await updateWhiteboard({ whiteboardId: board.id, title, ticketId: ticketId || null });
      if (!result.ok) {
        setErrors(result.error.fields ?? { _form: result.error.message });
        return;
      }
      toast.success("Board saved");
      router.refresh();
      onClose();
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Board details"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="wb-details" loading={pending}>Save</Button>
        </>
      }
    >
      <form id="wb-details" onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Name" htmlFor="wb-details-title" error={errors.title} required>
          <Input id="wb-details-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </Field>
        <TicketField id="wb-details-ticket" tickets={tickets} value={ticketId} onChange={setTicketId} error={errors.ticketId} />
        <FormError>{errors._form}</FormError>
      </form>
    </Modal>
  );
}
