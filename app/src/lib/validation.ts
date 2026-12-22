import { z } from "zod";
import {
  EntryKind,
  FollowUpStatus,
} from "@/generated/prisma/enums";
import { PERSONAL_MAX } from "@/lib/checklist";
import { CONTRIBUTION_STEP_KEYS } from "@/lib/contribution-steps";
import { looksLikeHtml } from "@/lib/note-artifacts";
import { STUDY_COLOR_KEYS } from "@/lib/study-colors";
import { tiptapContent } from "@/lib/notes";
import { WHITEBOARD_TEMPLATE_KEYS } from "@/lib/whiteboard-templates";
import {
  WORKFLOW_STATUS_ORDER,
  type WorkflowStatus,
} from "@/lib/workflow-status";

/**
 * Every server-side mutation validates its input through one of these.
 * Nothing from the client is trusted — not ids, not enum values, not dates.
 */

export const PASSWORD_MIN_LENGTH = 8;

// --- primitives -------------------------------------------------------------

/** A cuid-ish opaque id. Ownership is still verified against userId in the query. */
export const idSchema = z.string().trim().min(1, "Required").max(64);

export const ticketStatusSchema = z.enum(
  WORKFLOW_STATUS_ORDER,
) as z.ZodType<WorkflowStatus>;

export const entryKindSchema = z.enum(
  Object.values(EntryKind) as [string, ...string[]],
) as z.ZodType<EntryKind>;

/** Free text since 2026-10-01 — the options come from the user's Profile list. */
export const followUpChannelSchema = z.string().trim().min(1, "Required").max(60);

export const followUpStatusSchema = z.enum(
  Object.values(FollowUpStatus) as [string, ...string[]],
) as z.ZodType<FollowUpStatus>;

/** Free text since 2026-10-01 — the options come from the user's Profile list. */
export const resourceTypeSchema = z.string().trim().min(1, "Required").max(60);

/** Accepts "YYYY-MM-DD" or a Date; always yields a UTC-midnight Date. */
export const dateOnlySchema = z
  .union([z.string(), z.date()])
  .transform((value, ctx) => {
    const raw = value instanceof Date ? value.toISOString().slice(0, 10) : value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      ctx.addIssue({ code: "custom", message: "Expected a YYYY-MM-DD date" });
      return z.NEVER;
    }
    const parsed = new Date(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return parsed;
  });

export const optionalDateSchema = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((value, ctx) => {
    if (value === null || value === undefined || value === "") return null;
    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return parsed;
  });

export const tagsSchema = z
  .union([z.array(z.string()), z.string()])
  .optional()
  .transform((value) => {
    if (!value) return [] as string[];
    const list = Array.isArray(value) ? value : value.split(",");
    return Array.from(
      new Set(list.map((t) => t.trim()).filter(Boolean).slice(0, 25)),
    );
  });

/** Trim + collapse whitespace; used for anything rendered as a heading. */
const cleanLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Required")
    .max(max)
    .transform((s) => s.replace(/\s+/g, " "));

/**
 * Sticky-note text: keeps line breaks (at most one blank line). It is Markdown
 * (2026-12-18), so each line keeps its indentation and inner spaces (nested lists,
 * code); only trailing spaces go.
 */
const noteLines = (max: number) =>
  z
    .string()
    .transform((s) =>
      s
        .split(/\r?\n/)
        .map((line) => line.trimEnd())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    )
    .pipe(z.string().min(1, "Required").max(max));

const optionalCleanLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s.replace(/\s+/g, " ") || null)
    .optional();

const richText = (max: number) =>
  z.string().max(max).optional().transform((s) => (s ?? "").trimEnd());

// --- auth -------------------------------------------------------------------

export const registerSchema = z
  .object({
    name: cleanLine(120),
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(255),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
      .max(200),
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(255),
  password: z.string().min(1, "Password is required").max(200),
});

const newPasswordFields = {
  newPassword: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(200),
  confirmPassword: z.string().min(1, "Confirm the new password"),
};

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    ...newPasswordFields,
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "Choose a password you have not just used",
    path: ["newPassword"],
  });

export const adminResetPasswordSchema = z
  .object({
    userId: idSchema,
    ...newPasswordFields,
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const adminAccountConfirmationSchema = z.object({
  userId: idSchema,
  confirmationEmail: z.string().trim().toLowerCase().email("Enter the account email").max(255),
});

// --- work log ---------------------------------------------------------------

export const dayTypeSchema = z.enum(["Work", "Holiday", "Leave"]);

export const workLogDateSchema = z.object({
  date: dateOnlySchema,
  title: cleanLine(160).optional(),
  /** Only applied when the log is created. */
  dayType: dayTypeSchema.optional(),
});

/**
 * A day written as lines (`lib/day-lines.ts`). `base` is the text the page
 * started from, so a day changed elsewhere isn't overwritten.
 */
export const saveDaySchema = z.object({
  date: dateOnlySchema,
  text: z.string().max(60_000, "That's too long for one day. Keep it under 60,000 characters"),
  base: z.string().max(200_000),
  /** Statuses picked by hand, by ticket key. */
  statuses: z.record(z.string().max(64), ticketStatusSchema).default({}),
});

export const updateWorkLogSchema = z.object({
  workLogId: idSchema,
  title: cleanLine(160).optional(),
  dayType: dayTypeSchema.optional(),
});

export const deleteWorkLogSchema = z.object({ workLogId: idSchema });

// --- meetings ---------------------------------------------------------------

export const createMeetingSchema = z.object({
  workLogId: idSchema,
  name: cleanLine(120),
  notes: richText(20_000),
});

export const updateMeetingSchema = z.object({
  meetingId: idSchema,
  name: cleanLine(120).optional(),
  notes: richText(20_000),
});

export const deleteMeetingSchema = z.object({ meetingId: idSchema });

/** Link / unlink a Tracker Note as a meeting's minutes (MoM). */
export const meetingMinutesLinkSchema = z.object({ meetingId: idSchema, followUpId: idSchema });

// --- learning & attachments ------------------------------------------------

export const saveLearningNotesSchema = z.object({
  workLogId: idSchema,
  notes: richText(20_000),
});

/** Body of the leave-the-editor beacon (POST /api/work-logs/[id]/ai-refresh). */
export const refreshWorkLogAiSchema = z.object({
  workLogId: idSchema,
  tzOffset: z.number().int().min(-840).max(840).optional(),
  /** The Work Logs page waits for the answer; `force` rewrites even when nothing changed. */
  wait: z.boolean().default(false),
  force: z.boolean().default(false),
});

export const generateWorkLogSummarySchema = z.object({
  workLogId: idSchema,
  auto: z.boolean().optional(),
  /** The browser's `Date#getTimezoneOffset()` — decides which to-dos fall on the log's day. */
  tzOffset: z.number().int().min(-840).max(840).optional(),
});

/** A link people click. `url()` alone also accepts `javascript:` and `data:`. */
const webLinkSchema = z
  .string()
  .trim()
  .max(2000)
  .url("Enter a full link, e.g. https://example.com")
  .refine((value) => /^https?:\/\//i.test(value), "Only http(s) links are allowed");

export const addWorkLogLinkSchema = z.object({
  workLogId: idSchema,
  url: webLinkSchema,
  label: optionalCleanLine(160),
});

export const deleteWorkLogAttachmentSchema = z.object({ attachmentId: idSchema });

// --- tickets ----------------------------------------------------------------

/** "asu-1234" -> "ASU-1234". Letters/digits/dash/underscore only. */
export const ticketKeySchema = z
  .string()
  .trim()
  .min(1, "Enter a ticket ID")
  .max(64)
  .transform((s) => s.replace(/\s+/g, "").toUpperCase())
  .refine((s) => /^[A-Z0-9][A-Z0-9_-]*$/.test(s), {
    message: "Ticket ID may only contain letters, numbers, - and _",
  });

export const findTicketSchema = z.object({ ticketKey: ticketKeySchema });

export const upsertTicketForWorkLogSchema = z.object({
  workLogId: idSchema,
  ticketKey: ticketKeySchema,
  title: cleanLine(300).optional(),
  /** Project / site — used only when the ticket has to be created. */
  projectName: optionalCleanLine(160),
  status: ticketStatusSchema.optional(),
});

export const createTicketSchema = z.object({
  ticketKey: ticketKeySchema,
  title: cleanLine(300),
  projectName: optionalCleanLine(160),
  status: ticketStatusSchema.optional(),
});

export const saveTicketWorkUpdateSchema = z.object({
  workLogId: idSchema,
  /** Ticket.id (cuid), not the human key. */
  ticketId: idSchema,
  description: richText(20_000),
  status: ticketStatusSchema,
});

export const appendTicketHistoryEntrySchema = z.object({
  ticketId: idSchema,
  body: z.string().trim().min(1, "Write an update before saving").max(20_000),
  status: ticketStatusSchema,
});

export const deleteTicketHistoryEntrySchema = z.object({
  ticketId: idSchema,
  entryId: idSchema,
});

export const detachTicketFromWorkLogSchema = z.object({
  workLogId: idSchema,
  ticketId: idSchema,
});

export const updateTicketSchema = z.object({
  ticketId: idSchema,
  ticketKey: cleanLine(80).optional(),
  title: cleanLine(300).optional(),
  projectName: optionalCleanLine(160),
  status: ticketStatusSchema.optional(),
});

export const listTicketsSchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: ticketStatusSchema.optional(),
  take: z.coerce.number().int().min(1).max(200).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});

// --- notes -----------------------------------------------------------------
// Notes are notebooks now (Note -> Section -> Page) and validate through
// `lib/notes.ts`, which the editor imports too. Nothing lives here.

// --- resources --------------------------------------------------------------

export const createResourceSchema = z.object({
  title: cleanLine(300),
  description: richText(5_000),
  type: resourceTypeSchema.optional(),
  url: webLinkSchema.nullish().or(z.literal("")),
  content: richText(100_000),
  tags: tagsSchema,
});

export const updateResourceSchema = createResourceSchema.partial().extend({
  resourceId: idSchema,
});

export const deleteResourceSchema = z.object({ resourceId: idSchema });

/** Fold look-alike resource types into one (Resources merge note). */
export const mergeResourceTypesSchema = z.object({
  from: z.array(resourceTypeSchema).min(1).max(10),
  into: resourceTypeSchema,
});

/** Undo a merge: put each resource back on its old type and restore the type list. */
export const undoMergeResourceTypesSchema = z.object({
  moves: z.array(z.object({ resourceId: idSchema, type: resourceTypeSchema })).max(1000),
  types: z.array(resourceTypeSchema).max(50),
});

// --- follow-ups -------------------------------------------------------------

/** A follow-up due date is a plain calendar day; no time component is stored. */
export const followUpDueDateSchema = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((value, ctx) => {
    if (value === null || value === undefined || value === "") return null;
    const raw =
      value instanceof Date ? value.toISOString().slice(0, 10) : value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      ctx.addIssue({ code: "custom", message: "Expected a YYYY-MM-DD date" });
      return z.NEVER;
    }
    const parsed = new Date(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return parsed;
  });

/**
 * A Tracker update's rich text: a TipTap document, capped by serialised size.
 * It's rendered only through the editor schema (unknown nodes and non-upload
 * image sources are dropped there), never as raw HTML.
 */
const richDocSchema = z
  .unknown()
  .optional()
  .refine((value) => value === undefined || (typeof value === "object" && value !== null && (value as { type?: unknown }).type === "doc"), "Invalid text")
  .refine((value) => value === undefined || JSON.stringify(value).length <= 300_000, "That note is too long");

/** Write a new MoM from a meeting card: a Tracker Note tagged `mom`, linked to the meeting. */
export const createMeetingMinutesSchema = z.object({
  meetingId: idSchema,
  subject: cleanLine(300),
  doc: richDocSchema,
  tags: tagsSchema,
});

export const createFollowUpSchema = z
  .object({
    kind: entryKindSchema.default("FollowUp"),
    /** Optional here, then required for FollowUp in the refinement below. */
    person: z.string().trim().max(120).optional(),
    /** Line breaks survive only on a personal to-do (a sticky note); see the transform below. */
    subject: noteLines(PERSONAL_MAX),
    ticketKey: z.string().trim().max(64).nullish().or(z.literal("")),
    dueDate: followUpDueDateSchema,
    /** Optional: a thread can be opened before there is anything to record. */
    note: z.string().trim().max(10_000).optional(),
    doc: richDocSchema,
    channel: followUpChannelSchema.optional(),
    occurredAt: optionalDateSchema,
    /** The first message came from them ("They told me"). Ignored for anything but a FollowUp. */
    fromThem: z.boolean().optional(),
    tags: tagsSchema,
    /** A personal to-do (sticky note). Ignored for anything but a Task. */
    personal: z.boolean().optional(),
    /** Star it as it's created. Anything but `true` is ignored, as the phone always did. */
    pinned: z.boolean().optional().catch(undefined),
  })
  .superRefine((value, ctx) => {
    // Only a follow-up is addressed to someone. A task or a note is yours, so
    // demanding a name there would be noise — and a Note has no date either.
    if (value.kind === "FollowUp" && !value.person) {
      ctx.addIssue({
        code: "custom",
        path: ["person"],
        message: "Who did you update?",
      });
    }
    if (value.kind === "Note" && value.dueDate) {
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Notes have no due date — add it as a to-do instead",
      });
    }
    if (!(value.kind === "Task" && value.personal) && value.subject.length > 300) {
      ctx.addIssue({ code: "custom", path: ["subject"], message: "Keep it under 300 characters" });
    }
  })
  // Everything but a sticky note is a one-line title.
  .transform((value) =>
    value.kind === "Task" && value.personal ? value : { ...value, subject: value.subject.replace(/\s+/g, " ") },
  );

/** Change the title of a note, work to-do or follow-up. */
export const renameFollowUpSchema = z.object({ followUpId: idSchema, subject: cleanLine(300) });

/** Rewrite a personal to-do's text: title and details together, line breaks kept. */
export const editPersonalTodoSchema = z.object({ followUpId: idSchema, subject: noteLines(PERSONAL_MAX) });

/** Tick one checklist item in a personal to-do; `line` is its first line as the user saw it. */
export const tickPersonalTodoSchema = z.object({ followUpId: idSchema, index: z.number().int().min(0).max(PERSONAL_MAX), line: z.string().max(PERSONAL_MAX), done: z.boolean() });

/**
 * A change from the phone (`PATCH /api/mobile/tracker/:id`), one at a time, the
 * same edits the Tracker allows inline: tick/untick, rewrite a sticky note's
 * text, star/unstar, or move the due date.
 */
export const mobileTrackerPatchSchema = z
  .object({
    status: followUpStatusSchema.optional(),
    subject: noteLines(PERSONAL_MAX).optional(),
    pinned: z.boolean().optional(),
    /** "YYYY-MM-DD", or null to clear. Kept raw so "absent" and "clear" differ; parse with `followUpDueDateSchema`. */
    dueDate: z.union([z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a YYYY-MM-DD date"), z.null()]).optional(),
  })
  .refine(
    (value) => [value.status, value.subject, value.pinned, value.dueDate].filter((field) => field !== undefined).length === 1,
    "Send one change: a status, a subject, pinned or a due date",
  );

/**
 * Appending is the only write that touches history, so `note` is required —
 * except for their reply, where "they replied" is itself the fact worth keeping.
 */
export const addFollowUpUpdateSchema = z
  .object({
    followUpId: idSchema,
    note: z.string().trim().max(10_000),
    doc: richDocSchema,
    channel: followUpChannelSchema.optional(),
    occurredAt: optionalDateSchema,
    fromThem: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.fromThem && !value.note && !value.doc) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "Write something first" });
    }
  });

export const editFollowUpUpdateSchema = z
  .object({
    updateId: idSchema,
    note: z.string().trim().max(10_000),
    doc: richDocSchema,
  })
  .superRefine((value, ctx) => {
    if (!value.note && !value.doc) ctx.addIssue({ code: "custom", path: ["note"], message: "Write something first" });
  });

export const listUpdateRevisionsSchema = z.object({ updateId: idSchema });

export const setFollowUpPinnedSchema = z.object({
  followUpId: idSchema,
  pinned: z.boolean(),
});

export const setFollowUpArchivedSchema = z.object({
  followUpId: idSchema,
  archived: z.boolean(),
});

export const setFollowUpStatusSchema = z.object({
  followUpId: idSchema,
  status: followUpStatusSchema,
});

/** "I pinged them": one message from you plus a cleared Reminder (`lib/follow-ups.ts` → `pingFollowUp`). */
export const pingFollowUpSchema = z.object({
  followUpId: idSchema,
  channel: followUpChannelSchema.optional(),
});

export const rescheduleFollowUpSchema = z.object({
  followUpId: idSchema,
  dueDate: followUpDueDateSchema,
});

/**
 * Back- or re-date when an entry was added (a note written up days after the
 * meeting). The client sends the new instant — the picked day at the entry's
 * old local time — so "d MMM" reads the same in the user's timezone.
 */
export const setFollowUpAddedSchema = z.object({
  followUpId: idSchema,
  createdAt: z.coerce
    .date()
    .refine((value) => value.getUTCFullYear() >= 2000, "Pick a date from 2000 on")
    .refine((value) => value.getTime() <= Date.now() + 36 * 60 * 60 * 1000, "The added date can't be in the future"),
});

export const deleteFollowUpSchema = z.object({ followUpId: idSchema });

export const setNotePersonSchema = z.object({
  followUpId: idSchema,
  person: z.string().trim().max(120).nullable(),
});

export const setFollowUpTagsSchema = z.object({
  followUpId: idSchema,
  tags: tagsSchema,
});

/** A work log's calendar day, for the "to-dos that day" card. */
export const todosForDaySchema = z.object({ date: followUpDueDateSchema });
export const trackerForRangeSchema = z.object({ from: z.coerce.date(), to: z.coerce.date() }).refine((value) => value.from < value.to, "`from` must be before `to`");

// --- quick log --------------------------------------------------------------

export const quickLogKindSchema = z.enum(["worklog", "todo", "followup"]);

/** Step 1: the pasted text goes to the AI. Nothing is written. */
export const draftQuickLogSchema = z.object({
  kind: quickLogKindSchema,
  text: z
    .string()
    .trim()
    .min(1, "Paste some text first")
    .max(12_000, "That's too long — keep it under 12,000 characters"),
  /** The work log's day. */
  date: dateOnlySchema,
  /** The browser's own today, so "tomorrow" / "Friday" resolve in the user's timezone. */
  today: dateOnlySchema,
});

/** The work-log template for a day (that day's meeting cards). */
export const quickLogTemplateSchema = z.object({ date: dateOnlySchema });

const quickFollowUpSchema = z.object({
  person: z.string().trim().min(1, "Who is the follow-up with?").max(120),
  subject: cleanLine(300),
  note: z.string().trim().max(10_000).optional(),
  channel: followUpChannelSchema.optional(),
});

/**
 * Step 2: the reviewed draft, as edited in the preview. Re-validated in full —
 * ticket keys are looked up again by key + userId, never trusted as ids.
 */
export const applyQuickLogSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("worklog"),
    date: dateOnlySchema,
    meetings: z
      .array(z.object({ name: cleanLine(120), notes: z.string().trim().min(1, "Meeting notes are empty").max(20_000) }))
      .max(20),
    tickets: z
      .array(
        z.object({
          key: ticketKeySchema,
          title: optionalCleanLine(300),
          projectName: optionalCleanLine(160),
          status: ticketStatusSchema,
          update: z.string().trim().max(20_000),
        }),
      )
      .max(30),
    workDone: richText(20_000),
    followUps: z.array(quickFollowUpSchema).max(20),
  }),
  z.object({
    kind: z.literal("todo"),
    todos: z
      .array(z.object({ subject: cleanLine(300), dueDate: followUpDueDateSchema }))
      .min(1, "Nothing to add")
      .max(50),
  }),
  z.object({
    kind: z.literal("followup"),
    followUps: z.array(quickFollowUpSchema).min(1, "Nothing to add").max(30),
  }),
]);

// --- profile ---------------------------------------------------------------

export const updateProfileSchema = z.object({
  name: z.string().trim().max(80, "Keep the name under 80 characters"),
  /** "YYYY-MM-DD", or null to use the app default. */
  sprintStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date").nullable(),
  sprintLengthDays: z.number().int().min(5, "At least 5 days").max(42, "At most 6 weeks"),
  ticketsEnabled: z.boolean(),
});

export const saveOpenRouterKeySchema = z.object({
  apiKey: z.string().trim().min(10, "That doesn't look like an OpenRouter key").max(300).regex(/^\S+$/, "Keys don't contain spaces"),
});

export const saveGroqKeySchema = z.object({
  apiKey: z.string().trim().min(10, "That doesn't look like a Groq key").max(300).regex(/^\S+$/, "Keys don't contain spaces"),
});

/** Comma-separated OpenRouter model ids, or "" for the default. */
export const saveOpenRouterModelSchema = z.object({
  model: z.string().trim().max(500).regex(/^([\w.\-/:]+(\s*,\s*[\w.\-/:]+)*)?$/, "Use model ids like openrouter/free, separated by commas"),
});

/** Reports: the dates a report covers, "YYYY-MM-DD" each (2026-12-17: any From–To, not only a sprint). */
const reportDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const reportRangeShape = { from: reportDay, to: reportDay };
/** Up to 366 days; keys are yyyy-MM-dd, so they compare as dates. */
const reportRangeOk = (value: { from: string; to: string }) => value.from <= value.to && (Date.parse(value.to) - Date.parse(value.from)) / 86_400_000 < 366;
const reportRangeError = { message: "Pick a To date on or after From, at most a year later", path: ["to"] };

export const generateReportSchema = z.object(reportRangeShape).refine(reportRangeOk, reportRangeError);

export const editReportSchema = z.object({
  ...reportRangeShape,
  content: z.string().trim().min(1, "The report can't be empty — Regenerate to start over").max(15_000, "Keep the report under 15,000 characters"),
}).refine(reportRangeOk, reportRangeError);

export const toggleResourceFavoriteSchema =z.object({ resourceId: idSchema, favorite: z.boolean() });

// --- profile lists -----------------------------------------------------------

const listValue = z.string().trim().min(1, "Required").max(60);

export const setOrderedListSchema = z.object({
  kind: z.enum(["FollowUpChannel", "ResourceType", "DefaultMeeting"]),
  values: z.array(listValue).max(50),
});

export const resetOrderedListSchema = z.object({
  kind: z.enum(["FollowUpChannel", "ResourceType", "DefaultMeeting"]),
});

export const projectNameSchema = z.object({ name: listValue });

const tagKind = z.enum(["NoteTag", "ResourceTag"]);
const tagValue = z.string().trim().min(1, "Required").max(40);

export const tagSchema = z.object({ kind: tagKind, tag: tagValue });

export const tagKindSchema = z.object({ kind: tagKind });

/** An icon from the note icon index: "si:SiGithub", "lu:LuGlobe", "fa6:FaBook". null = back to the guess. */
export const setResourceTypeIconSchema = z.object({
  type: listValue,
  icon: z.string().regex(/^(si|lu|fa6):[A-Za-z0-9]{2,60}$/, "Pick an icon from the list").nullable(),
});

export const renameTagSchema = z.object({ kind: tagKind, from: tagValue, to: tagValue });

// --- gmail import --------------------------------------------------------------

/** Profile → Gmail import: which subjects to read and which resource type its modules become. */
export const saveGmailRuleSchema = z.object({
  label: z.string().trim().min(1, "Enter how the subject starts").max(100),
  resourceType: listValue,
});

export const undoGmailImportSchema = z.object({ messageId: idSchema });

// --- github --------------------------------------------------------------------

/** Profile → GitHub: a fine-grained token, and whose repositories it lists (empty = its maker's). */
export const connectGithubSchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, "Paste your GitHub token")
    .refine((value) => !/^gh[a-z]_/.test(value), "This is another kind of GitHub token, which can also change things. Make a fine-grained one with the link above.")
    .refine((value) => /^gh[a-z]_/.test(value) || /^github_pat_[A-Za-z0-9_]{20,255}$/.test(value), "A fine-grained token starts with github_pat_. Copy all of it."),
  owner: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{0,64}$/, "Use the name from its GitHub address, like acme in github.com/acme")
    .transform((value) => value || undefined),
});

export const readAboutSchema = z.object({ owner: z.string().min(1).max(64), repoId: z.number().int().positive() });

export const disconnectGithubSchema = z.object({ id: idSchema });

// --- achievements ------------------------------------------------------------

const optionalDayKey = z
  .string()
  .trim()
  .refine((s) => s === "" || /^\d{4}-\d{2}-\d{2}$/.test(s), "Pick a valid date")
  .nullable()
  .optional()
  .transform((s) => (s ? new Date(`${s}T00:00:00.000Z`) : null));

export const achievementSchema = z
  .object({
    title: cleanLine(160),
    type: z.string().trim().min(1, "Required").max(60),
    status: z.enum(["InProgress", "Completed"]),
    assignedBy: optionalCleanLine(80),
    startDate: optionalDayKey,
    endDate: optionalDayKey,
    description: richText(5000),
  })
  .refine((data) => !data.startDate || !data.endDate || data.endDate >= data.startDate, {
    message: "End date can't be before the start date",
    path: ["endDate"],
  });

export const updateAchievementSchema = z.object({ achievementId: idSchema, data: achievementSchema });

export const achievementIdSchema = z.object({ achievementId: idSchema });

export const achievementFileIdSchema = z.object({ fileId: idSchema });

// --- whiteboards --------------------------------------------------------------

/** Blank or null = no ticket. The ticket's owner is checked in lib/whiteboards.ts. */
const optionalTicketRef = z
  .string()
  .trim()
  .max(64)
  .nullable()
  .optional()
  .transform((s) => s || null);

export const createWhiteboardSchema = z.object({
  title: cleanLine(120),
  template: z.enum(WHITEBOARD_TEMPLATE_KEYS),
  ticketId: optionalTicketRef,
});

export const updateWhiteboardSchema = z.object({
  whiteboardId: idSchema,
  title: cleanLine(120),
  ticketId: optionalTicketRef,
});

export const whiteboardIdSchema = z.object({ whiteboardId: idSchema });

/**
 * What the editor saves (PUT /api/whiteboards/[id]). Elements, view settings and
 * images stay Excalidraw's own shapes (checked loosely: objects, with limits); the
 * editor runs them through Excalidraw's `restore` again when the board opens.
 */
export const whiteboardSceneSchema = z.object({
  scene: z.object({
    elements: z.array(z.record(z.string(), z.unknown())).max(20000),
    appState: z.record(z.string(), z.unknown()),
    files: z.record(z.string().max(100), z.record(z.string(), z.unknown())),
  }),
  /** An SVG picture for the list; dropped when too large. */
  preview: z.string().max(400_000).nullable(),
});

// --- contributions -----------------------------------------------------------

/** A drupal.org issue as a link, or just its number ("#3575564"). Blank = none. A GitLab link can end in a short number: new projects count from 1. */
const issueRefSchema = z
  .string()
  .trim()
  .max(500)
  .transform((value, ctx) => {
    if (!value) return null;
    const bare = /^#?(\d{4,9})$/.exec(value);
    if (bare) return { number: Number(bare[1]), url: `https://www.drupal.org/node/${bare[1]}`, project: null };
    let link: URL | null = null;
    try { link = new URL(value); } catch { /* reported below */ }
    const number = link && /^https?:$/.test(link.protocol) ? /\/-\/(?:issues|work_items)\/(\d{1,9})(?:\/|$)/.exec(link.pathname)?.[1] ?? /\/(\d{4,9})(?:\/|$)/.exec(link.pathname)?.[1] : undefined;
    if (!link || !number) {
      ctx.addIssue({ code: "custom", message: "Paste the issue link, or its number" });
      return z.NEVER;
    }
    return { number: Number(number), url: link.href, project: /\/project\/([a-z0-9_]+)\//.exec(link.pathname)?.[1] ?? null };
  });

/** "310", "!310" or the merge request's link. Blank = none. */
const mergeRequestSchema = z
  .string()
  .trim()
  .max(500)
  .transform((value, ctx) => {
    if (!value) return null;
    const number = /^!?(\d{1,7})$/.exec(value)?.[1] ?? /\/merge_requests\/(\d{1,7})(?:\D|$)/.exec(value)?.[1];
    if (!number) {
      ctx.addIssue({ code: "custom", message: "Enter its number, e.g. 310" });
      return z.NEVER;
    }
    return Number(number);
  });

export const contributionStepSchema = z.enum(CONTRIBUTION_STEP_KEYS);

export const createContributionSchema = z.object({
  module: cleanLine(80),
  title: cleanLine(300),
  issue: issueRefSchema,
  mergeRequest: mergeRequestSchema,
  steps: z.array(contributionStepSchema).max(CONTRIBUTION_STEP_KEYS.length),
});

/** Everything the Edit popup can change. `steps` holds only the ones the user changed. */
export const updateContributionSchema = z.object({
  contributionId: idSchema,
  module: cleanLine(80),
  title: cleanLine(300),
  issue: issueRefSchema,
  mergeRequest: mergeRequestSchema,
  steps: z.partialRecord(contributionStepSchema, z.boolean()),
  closed: z.boolean(),
  problem: z.string().max(20_000),
  commentDraft: z.string().max(20_000),
  commitMessage: z.string().max(5_000),
  notes: z.string().max(20_000),
  folder: optionalCleanLine(500),
  branch: optionalCleanLine(255),
});

export const contributionIdSchema = z.object({ contributionId: idSchema });

/** drupal.org username, as in git.drupalcode.org/<name>. */
export const drupalAccountSchema = z.object({ username: z.string().trim().regex(/^[\w.-]{1,60}$/, "Enter your username, e.g. the last part of git.drupalcode.org/your-name") });

export const drupalCheckSchema = z.object({ restore: z.boolean().default(false) });

/** What the Mac check sends (public/mac-check.mjs): one entry per issue branch, and what docs/issues.md says about each issue. */
export const macCheckSchema = z.object({
  contributions: z
    .array(
      z.object({
        project: z.string().regex(/^[a-z0-9_]{1,64}$/),
        issueNumber: z.number().int().min(1_000).max(999_999_999),
        branch: z.string().min(1).max(255),
        folder: z.string().min(1).max(500),
        title: z.string().trim().max(300),
        commitMessage: z.string().trim().max(5_000),
        fixed: z.boolean(),
        pushed: z.boolean(),
        uncommitted: z.number().int().min(0).max(1_000_000),
        unpushed: z.number().int().min(0).max(1_000_000),
      }),
    )
    .max(300),
  /** Missing from a script installed before 2026-12-22: then the saved write-ups stay. */
  writeUps: z.array(z.object({ issueNumber: z.number().int().min(1_000).max(999_999_999), text: z.string().trim().min(1).max(20_000) })).max(300).optional(),
});

/** Ask your workspace: one question, plus a few earlier turns for follow-ups. */
/**
 * A Tracker item the Ask AI drafted. Checked here so a malformed reply never
 * reaches the chat; adding it still goes through `createFollowUpSchema`.
 */
export const askProposalSchema = z
  .object({
    kind: z.enum(["todo", "followup", "note"]),
    subject: z.string().trim().min(1).max(300),
    person: z.string().trim().max(120).nullish(),
    note: z.string().trim().max(2_000).nullish(),
    due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
    tags: z.array(z.string().trim().max(40)).max(8).nullish(),
  })
  .refine((item) => item.kind !== "followup" || Boolean(item.person), "A follow-up needs a person")
  .transform((item) => ({
    action: "create" as const,
    kind: item.kind === "todo" ? ("Task" as const) : item.kind === "followup" ? ("FollowUp" as const) : ("Note" as const),
    subject: item.subject.replace(/\s+/g, " "),
    person: item.kind === "followup" ? item.person!.trim() : null,
    note: item.note || null,
    dueDate: item.kind === "note" ? null : (item.due ?? null),
    tags: (item.tags ?? []).map((tag) => tag.replace(/^#/, "").toLowerCase()).filter(Boolean),
  }));
/** A change to an existing Tracker entry the Ask AI proposed, by record number (the server maps it to an id). */
export const askChangeSchema = z
  .object({
    record: z.coerce.number().int().min(1),
    change: z.enum(["done", "reopen", "reschedule", "add_update"]),
    due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
    note: z.string().trim().max(2_000).nullish(),
    from_them: z.boolean().nullish(),
  })
  .transform((value) => ({
    record: value.record,
    change: value.change === "add_update" ? ("update" as const) : value.change,
    due: value.due ?? null,
    note: value.note || null,
    fromThem: Boolean(value.from_them),
  }));

/** Ask's work-log lookup: a date range of at most 62 days. */
export const askRangeSchema = z
  .object({ from: dateOnlySchema, to: dateOnlySchema })
  .refine((range) => range.from <= range.to && range.to.getTime() - range.from.getTime() <= 62 * 86_400_000, "At most 62 days, from before to");

type AskCreate = z.output<typeof askProposalSchema>;
type AskChange = {
  action: "done" | "reopen" | "reschedule" | "update";
  entryId: string;
  kind: AskCreate["kind"];
  subject: string;
  dueDate: string | null;
  note: string | null;
  fromThem: boolean;
  /** The item's due date now, so two same-named items can be told apart on the card. */
  currentDue: string | null;
};
/**
 * A notebook Ask proposed to create (`noteId` null) or to rename / re-describe /
 * re-icon. `subject` is the title it'll have; `currentTitle` the one it has now.
 * Applied through `saveNotebookDetails` in actions/notes.ts.
 */
type AskNotebook = {
  action: "notebook";
  kind: "Notebook";
  noteId: string | null;
  subject: string;
  currentTitle: string | null;
  description: string | null;
  iconName: string | null;
  iconLibrary: string | null;
  iconLabel: string | null;
  /** The notebook as it is now, for the card's before → after (changes only). */
  before: { title: string; description: string | null; iconLabel: string | null } | null;
  /** Set when a pasted document goes into its pages: what that does to them. */
  document: { pages: number; newPages: number; changedPages: number; removedPages: number; reshaped: boolean } | null;
  dueDate: null;
};
/** One thing Ask proposes; the chat applies it through the normal Tracker (or notebook) actions when the user confirms. */
export type AskProposal = AskCreate | AskChange | AskNotebook;

/** Ask's create_notebook / change_notebook / save_document tool arguments. `icon` is a word to search the icon sets for. */
export const askNotebookSchema = z.object({
  notebook: z.string().trim().max(200).nullish(),
  title: z.string().trim().min(2, "A notebook title needs at least 2 characters").max(200).nullish(),
  description: z.string().trim().max(2_000).nullish(),
  icon: z.string().trim().max(60).nullish(),
  /** create_notebook while a document is in the chat: they really want it empty. */
  empty: z.boolean().nullish(),
});

/** Create a notebook (no `noteId`) or change an existing one's title, description or icon. */
export const notebookDetailsSchema = z.object({
  noteId: idSchema.nullish(),
  title: z.string().trim().min(2, "Give the notebook a title").max(200),
  description: z.string().trim().max(2_000).nullish(),
  iconName: z.string().trim().max(100).nullish(),
  iconLibrary: z.enum(["si", "lu", "fa6"]).nullish(),
});

/** A pasted markdown document can be long; lib/ask.ts holds ordinary messages to ASK_MESSAGE_MAX. */
export const ASK_DOCUMENT_MAX = 100_000;
export const ASK_MESSAGE_MAX = 500;

export const askWorkspaceSchema = z.object({
  question: z.string().trim().min(2, "Type a message first").max(ASK_DOCUMENT_MAX, "That document is too long to import in one go"),
  history: z
    .array(z.object({ question: z.string().max(500), answer: z.string().max(4_000) }))
    .max(10)
    .default([]),
  /** The browser's local day, so "today" and "this week" mean the user's day. */
  today: dateOnlySchema,
  /** A document pasted earlier in the chat, sent again so a later "yes, new one" can save it. */
  document: z.string().max(ASK_DOCUMENT_MAX).optional(),
});

/** A document from Ask saved as notebook pages: into `noteId`, or as a new notebook (lib/note-import.ts parses it again here). */
export const notebookImportSchema = z.object({
  markdown: z.string().trim().min(2).max(ASK_DOCUMENT_MAX, "That document is too long to import in one go"),
  noteId: idSchema.nullish(),
  title: z.string().trim().min(2, "Give the notebook a title").max(200),
  description: z.string().trim().max(2_000).nullish(),
  iconName: z.string().trim().max(100).nullish(),
  iconLibrary: z.enum(["si", "lu", "fa6"]).nullish(),
});

/** An HTML page added to a note (lib/note-artifacts.ts has the size limit). */
export const noteArtifactSchema = z.object({
  title: z.string().trim().min(1, "Give the artifact a title").max(200, "Keep the title under 200 characters"),
  html: z.string().refine(looksLikeHtml, "That file isn't an HTML page"),
});

/** Turn a notebook's public link on or off. */
export const noteShareSchema = z.object({ noteId: idSchema, shared: z.boolean() });

/** One page's body, saved from the artifact study view. */
export const notePageContentSchema = z.object({
  noteId: idSchema,
  pageId: idSchema,
  content: tiptapContent,
  /** More edits are coming: save, but don't refresh the page behind the study view yet. */
  live: z.boolean().optional(),
});

/** Where Claude wants an artifact saved (lib/claude-artifacts.ts). Notebook and section go by title or id. */
export const artifactDestinationSchema = z.object({
  title: z.string().trim().min(1, "Give the artifact a title").max(200).describe("The artifact's title, shown on its card."),
  notebook: z.string().trim().min(1).max(200).describe("The notebook's title or id."),
  section: z.string().trim().min(1).max(200).describe("The section's title or id, inside that notebook."),
  page_title: z.string().trim().min(1).max(200).optional().describe("The new page's title. Left out, it is the artifact's title."),
  create_missing: z.boolean().optional().describe("Create the notebook or section if it doesn't exist. Never set it on the first try: a name that isn't found may be a typo. Set it only after the user said they want a new one."),
  replace: z.boolean().optional().describe("If the section already has a page with this title, swap the artifact on it and keep the user's notes. Only when the user asked to update it."),
});
export type ArtifactDestination = z.infer<typeof artifactDestinationSchema>;

// --- study timeline ------------------------------------------------------------

/** "One chapter per line" from a textarea: blank lines dropped, spaces collapsed. */
const chapterLines = z
  .string()
  .max(8000)
  .transform((text) => text.split(/\r?\n/).map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean))
  .pipe(z.array(z.string().max(120, "Keep each chapter under 120 characters")).max(60, "Add up to 60 chapters at a time"));

const studySubjectFields = {
  name: cleanLine(120),
  color: z.enum(STUDY_COLOR_KEYS),
  checkpointLabel: optionalCleanLine(60),
  checkpointDate: optionalDayKey,
};

export const createStudySubjectSchema = z.object({ ...studySubjectFields, chapters: chapterLines });

/**
 * A subject Claude makes over MCP (lib/claude-study.ts), with each chapter's note pages.
 * Snake case like the other MCP tools; notebook, section and pages go by title or id.
 */
export const claudeStudySubjectSchema = z.object({
  name: cleanLine(120).describe("The subject's name, e.g. the course or topic."),
  color: z.enum(STUDY_COLOR_KEYS).optional().describe("The card's colour. Left out, it is blue."),
  checkpoint_label: optionalCleanLine(60).describe('What the path ends at, e.g. "Final exam" or "Interview". Leave out if the user named none.'),
  checkpoint_date: optionalDayKey.describe("The checkpoint's day as YYYY-MM-DD. Leave out if the user gave none."),
  chapters: z
    .array(
      z.object({
        title: cleanLine(120).describe("The chapter's name."),
        notebook: z.string().trim().min(1).max(200).optional().describe("The notebook (title or id) its pages are in."),
        section: z.string().trim().min(1).max(200).optional().describe("A section (title or id) in that notebook. With no pages, every page in it is linked."),
        pages: z.array(z.string().trim().min(1).max(200)).max(100).optional().describe("Page titles or ids to link, inside that section if one is given, else anywhere in the notebook."),
      }),
    )
    .min(1, "Give at least one chapter")
    .max(60, "Up to 60 chapters")
    .describe("The chapters in study order. Each may link to note pages; finished state starts empty."),
});
export type ClaudeStudySubject = z.infer<typeof claudeStudySubjectSchema>;

export const updateStudySubjectSchema = z.object({ subjectId: idSchema, ...studySubjectFields });

export const studySubjectIdSchema = z.object({ subjectId: idSchema });

export const addStudyChaptersSchema = z.object({
  subjectId: idSchema,
  chapters: chapterLines.refine((titles) => titles.length > 0, "Write at least one chapter"),
});

export const renameStudyChapterSchema = z.object({ chapterId: idSchema, title: cleanLine(120) });

export const studyChapterIdSchema = z.object({ chapterId: idSchema });

export const moveStudyChapterSchema = z.object({ chapterId: idSchema, direction: z.enum(["up", "down"]) });

export const setStudyChapterFinishedSchema = z.object({ chapterId: idSchema, finished: z.boolean() });

/** Attach a Notes page or a Resource. Ownership of both ends is checked in lib/study.ts. */
export const linkStudyChapterSchema = z.object({
  chapterId: idSchema,
  kind: z.enum(["page", "resource"]),
  targetId: idSchema,
});

export const studyChapterLinkIdSchema = z.object({ linkId: idSchema });
