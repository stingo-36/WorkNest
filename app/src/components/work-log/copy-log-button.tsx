"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { toast } from "@/components/ui/toast";

/** Copies the whole log as plain text (for stand-ups, chat, email). */
export function CopyLogButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Log copied as text");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy — your browser blocked clipboard access");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="lg-btn"
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      {copied ? "Copied" : "Copy as text"}
    </button>
  );
}
