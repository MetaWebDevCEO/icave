"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { formatCalendarDateShort, getUtcYmd, parseAsCalendarDate } from "@/lib/calendar-date";
import {
  maxEvidenceFiles,
  maxSubmissionSizeBytes,
  parseSubmissionFiles,
  type SubmissionFile,
} from "@/lib/submission-files";
import { FileText as DocumentIcon } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/utils/supabase/client";
import type { UpdateAssignmentResult } from "@/app/platform/task/update-assignment";
import type { ReturnToPendingResult } from "@/app/platform/task/return-assignment";
import { sileo } from "sileo";

const MAX_SUBMISSION_SIZE_BYTES = maxSubmissionSizeBytes();
const MAX_EVIDENCE_FILES = maxEvidenceFiles();

type UserRole = "revisor" | "usuario";

export type TaskRow = {
  id: string;
  created_at: string | null;
  status: string | null;
  title: string | null;
  description?: string | null;
  due_at?: string | null;
  priority?: string | null;
  assigned_to_email?: string | null;
  avatar_url?: string | null;
  revisor_id?: string | null;
  revisor_email?: string | null;
  revisor_display_name?: string | null;
  revisor_avatar_url?: string | null;
  submission_name?: string | null;
  submission_path?: string | null;
  submission_mime?: string | null;
  submission_files?: unknown;
  submitted_at?: string | null;
  submitted_by_email?: string | null;
  reviewer_comment?: string | null;
  reviewer_comment_at?: string | null;
};

function formatShortDate(value: string | null | undefined) {
  return formatCalendarDateShort(value);
}

function getPriorityTone(priority: string | null | undefined) {
  const label = getPriorityOptionValue(priority);
  if (label === "Urgente") {
    return "bg-[#003373] text-white ring-[#003373] dark:bg-[#003373] dark:text-white dark:ring-[#0A4A9E]";
  }
  if (label === "Medio") {
    return "bg-[#e8f7fc] text-[#0077a8] ring-[#b6e6f5] dark:bg-[#009ADD]/15 dark:text-[#7dd3f0] dark:ring-[#009ADD]/40";
  }
  return "bg-[#EAF0FB] text-[#003373] ring-[#c9d9f5] dark:bg-[#003373]/20 dark:text-[#9FC2FF] dark:ring-[#0A4A9E]";
}

function getPriorityAccent(priority: string | null | undefined) {
  const label = getPriorityOptionValue(priority);
  if (label === "Urgente") return "#003373";
  if (label === "Medio") return "#009ADD";
  return "#9FC2FF";
}

/** Prioridad de la DB → valor exacto del selector (Urgente / Medio / No Urgente). */
function getPriorityOptionValue(priority: string | null | undefined) {
  const normalized = (priority ?? "").trim().toLowerCase();
  const hasNoUrgente =
    normalized.includes("no urg") ||
    normalized.startsWith("no urg") ||
    normalized.includes("baja") ||
    normalized.includes("bajo") ||
    normalized === "low" ||
    normalized === "3";
  if (hasNoUrgente) return "No Urgente";
  if (
    normalized.startsWith("urg") ||
    normalized.includes("alta") ||
    normalized.includes("alto") ||
    normalized === "high" ||
    normalized === "1"
  ) {
    return "Urgente";
  }
  return "Medio";
}

/** `due_at` (ISO o date-only) → valor `YYYY-MM-DD` para el input date. */
function toDateInputValue(value: string | null | undefined) {
  const parts = getUtcYmd(value);
  if (!parts) return "";
  const [year, month, day] = parts;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getStatusTone(status: string | null | undefined) {
  const normalized = (status ?? "").trim().toLowerCase();

  if (normalized.includes("comp") || normalized.includes("done")) {
    return "bg-[#EAF0FB] text-[#0A4A9E] ring-1 ring-inset ring-[#c9d9f5] dark:bg-[#003373]/25 dark:text-[#9FC2FF] dark:ring-[#0A4A9E]";
  }
  if (normalized.includes("entreg")) {
    return "bg-[#e8f7fc] text-[#0077a8] ring-1 ring-inset ring-[#b6e6f5] dark:bg-[#009ADD]/15 dark:text-[#7dd3f0] dark:ring-[#009ADD]/40";
  }
  if (normalized.includes("prog") || normalized.includes("curso")) {
    return "bg-[#EAF0FB] text-[#003373] ring-1 ring-inset ring-[#9FC2FF] dark:bg-[#003373]/20 dark:text-[#9FC2FF] dark:ring-[#0A4A9E]";
  }
  return "bg-[#f4f5f7] text-[#5f6775] ring-1 ring-inset ring-slate-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700";
}

/** Día de calendario en UTC como número comparable (YYYYMMDD). */
function utcDayNumber(value: string | null | undefined): number | null {
  const parts = getUtcYmd(value);
  if (!parts) return null;
  const [year, month, day] = parts;
  return year * 10000 + month * 100 + day;
}

function isTaskCompleted(status: string | null | undefined) {
  const normalized = (status ?? "").trim().toLowerCase();
  return (
    normalized.includes("comp") ||
    normalized.includes("done") ||
    normalized.includes("termin") ||
    normalized.includes("final") ||
    normalized.includes("cerrad")
  );
}

/** Entrega registrada después de la fecha límite (comparación por día UTC). */
function wasDeliveredLate(t: TaskRow) {
  const submittedDay = utcDayNumber(t.submitted_at ?? null);
  const dueDay = utcDayNumber(t.due_at ?? null);
  if (submittedDay === null || dueDay === null) return false;
  return submittedDay > dueDay;
}

/** Entregada y todavía sin aprobar, fuera de la fecha límite. */
function isDeliveredLate(t: TaskRow) {
  const normalized = (t.status ?? "").trim().toLowerCase();
  if (!normalized.includes("entreg") || isTaskCompleted(normalized)) return false;
  return wasDeliveredLate(t);
}

/** Completada, pero se había entregado fuera de la fecha límite. */
function isCompletedLate(t: TaskRow) {
  if (!isTaskCompleted(t.status)) return false;
  return wasDeliveredLate(t);
}

function getTaskStatusLabel(t: TaskRow) {
  if (isCompletedLate(t)) return "Completada extemporánea";
  if (isDeliveredLate(t)) return "Entrega extemporánea";
  return t.status ?? "Pendiente";
}

function getTaskStatusTone(t: TaskRow) {
  if (isCompletedLate(t) || isDeliveredLate(t)) {
    return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200 dark:bg-rose-950/30 dark:text-rose-200 dark:ring-rose-900";
  }
  return getStatusTone(t.status);
}

function getCardAccent(t: TaskRow) {
  if (isCompletedLate(t) || isDeliveredLate(t)) return "#e11d48";
  const normalized = (t.status ?? "").trim().toLowerCase();
  if (normalized.includes("comp") || normalized.includes("done")) return "#003373";
  if (normalized.includes("entreg")) return "#009ADD";
  if (normalized.includes("prog") || normalized.includes("curso")) return "#0A4A9E";
  return getPriorityAccent(t.priority);
}

function getStatusDot(t: TaskRow) {
  return getCardAccent(t);
}

function initialsFromEmail(email: string | null | undefined) {
  const local = (email ?? "").split("@")[0] || "?";
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

function PriorityFlag({ priority }: { priority: string | null | undefined }) {
  const color = getPriorityAccent(priority);
  const label = getPriorityOptionValue(priority);
  return (
    <span
      title={`Prioridad: ${label}`}
      className="inline-flex h-5 w-5 items-center justify-center"
      aria-label={`Prioridad ${label}`}
    >
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill={color} aria-hidden="true">
        <path d="M3 1.75a.75.75 0 0 1 .75-.75h8.5a.75.75 0 0 1 .53 1.28L9.56 6l3.22 3.72A.75.75 0 0 1 12.25 11h-8.5v3.25a.75.75 0 0 1-1.5 0V1.75Z" />
      </svg>
    </span>
  );
}

function StatusCheck({ t }: { t: TaskRow }) {
  const done = isTaskCompleted(t.status);
  const color = getStatusDot(t);
  return (
    <span
      className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border-2"
      style={{
        borderColor: color,
        backgroundColor: done ? color : "transparent",
      }}
      aria-hidden="true"
    >
      {done ? (
        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 6.2 4.8 8.4 9.5 3.6" />
        </svg>
      ) : null}
    </span>
  );
}

function PropertyRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2 rounded-md px-1.5 py-1.5 transition-colors hover:bg-white/80 dark:hover:bg-zinc-950/50">
      <span className="truncate text-[11px] font-medium text-[#8b93a1]">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}


function getDueTone(value: string | null | undefined, status: string | null | undefined) {
  if (!value) return "text-zinc-500 dark:text-zinc-400";

  const normalizedStatus = (status ?? "").trim().toLowerCase();
  if (normalizedStatus.includes("comp") || normalizedStatus.includes("done") || normalizedStatus.includes("termin") || normalizedStatus.includes("final") || normalizedStatus.includes("cerrad") || normalizedStatus.includes("entreg")) {
    return "text-zinc-500 dark:text-zinc-400";
  }

  const due = parseAsCalendarDate(value);
  if (!due) return "text-zinc-500 dark:text-zinc-400";

  // Comparación en UTC (alineada con formatCalendarDateShort).
  const now = new Date();
  const todayUtcMidnight = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );

  const dueUtcMidnight = Date.UTC(
    due.getUTCFullYear(),
    due.getUTCMonth(),
    due.getUTCDate(),
    0,
    0,
    0,
    0
  );

  if (dueUtcMidnight < todayUtcMidnight) {
    return "text-red-600 dark:text-red-400";
  }

  return "text-zinc-700 dark:text-zinc-200";
}

function extractEntregaMeta(description: string | null | undefined) {
  const text = description ?? "";
  const path = /^\s*entrega:\s*(\S+)\s*$/im.exec(text)?.[1] ?? null;
  const submittedBy = /^\s*entregado por:\s*(.+)\s*$/im.exec(text)?.[1]?.trim() ?? null;
  const submittedAt = /^\s*entregado el:\s*(.+)\s*$/im.exec(text)?.[1]?.trim() ?? null;

  return { path, submittedBy, submittedAt };
}

function getVisibleDescription(description: string | null | undefined) {
  const text = description ?? "";
  const cleaned = text
    .split(/\r?\n/)
    .filter((line) => {
      const normalized = line.trim().toLowerCase();
      return (
        !normalized.startsWith("entrega:") &&
        !normalized.startsWith("entregado por:") &&
        !normalized.startsWith("entregado el:") &&
        !normalized.startsWith("enviado por:") &&
        !normalized.startsWith("enviado el:") &&
        !normalized.startsWith("[matriz]") &&
        !normalized.startsWith("evidencia")
      );
    })
    .join("\n")
    .trim();

  return cleaned || null;
}

function SubmitButton({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#003373] px-4 text-sm font-medium text-white hover:bg-[#0A4A9E] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="h-4 w-4 animate-spin"
          >
            <circle
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
              className="opacity-25"
            />
            <path
              d="M22 12a10 10 0 0 1-10 10"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </button>
  );
}

function CommentSubmitButton({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#009ADD] px-4 text-sm font-medium text-white hover:bg-[#0077a8] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="h-4 w-4 animate-spin"
          >
            <circle
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
              className="opacity-25"
            />
            <path
              d="M22 12a10 10 0 0 1-10 10"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </button>
  );
}

function hasDeliveryEvidence(t: TaskRow) {
  const files = parseSubmissionFiles(t);
  if (files.length > 0) return true;
  return Boolean(t.submitted_at || t.submitted_by_email);
}

export function TaskBoard({
  role,
  currentUserId,
  tasks,
  initialOpenId,
  onSubmit,
  downloadBasePath,
  onSaveComment,
  onDelete,
  onDeleteEvidence,
  onMarkCompleted,
  onUpdateAssignment,
  onReturnToPending,
}: {
  role: UserRole;
  currentUserId: string;
  tasks: TaskRow[];
  initialOpenId?: string;
  onSubmit: (formData: FormData) => Promise<void>;
  downloadBasePath: string;
  onSaveComment: (formData: FormData) => Promise<void>;
  onDelete: (formData: FormData) => Promise<void>;
  onDeleteEvidence?: (formData: FormData) => Promise<void>;
  onMarkCompleted?: (formData: FormData) => Promise<void>;
  onUpdateAssignment?: (formData: FormData) => Promise<UpdateAssignmentResult>;
  onReturnToPending?: (formData: FormData) => Promise<ReturnToPendingResult>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isReturning, setIsReturning] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!initialOpenId) return;
    if (!tasks.some((t) => t.id === initialOpenId)) return;
    resetModalState();
    setOpenId(initialOpenId);
  }, [initialOpenId, tasks]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  const selected = useMemo(() => {
    if (!openId) return null;
    return tasks.find((t) => t.id === openId) ?? null;
  }, [openId, tasks]);

  const deliveryFiles: SubmissionFile[] = selected
    ? parseSubmissionFiles(selected)
    : [];
  const deliveryMeta = extractEntregaMeta(selected?.description);
  const selectedHasDelivery =
    (selected ? hasDeliveryEvidence(selected) : false) ||
    deliveryFiles.length > 0;
  const visibleDescription = getVisibleDescription(selected?.description);
  const submittedAtLabel = selected?.submitted_at ?? deliveryMeta.submittedAt;
  const submittedByLabel = selected?.submitted_by_email ?? deliveryMeta.submittedBy;

  const isCompleted = (status: string | null | undefined) => {
    const normalized = (status ?? "").trim().toLowerCase();
    return normalized.includes("comp") || normalized.includes("done");
  };

  const resetModalState = () => {
    setSelectedFiles([]);
    setIsSavingEdit(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles((prev) => {
      const next = prev.filter((_, i) => i !== index);
      // Sincronizar el input file real
      if (fileInputRef.current) {
        const dt = new DataTransfer();
        next.forEach((f) => dt.items.add(f));
        fileInputRef.current.files = dt.files;
      }
      return next;
    });
  };

  return (
    <>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {tasks.map((t) => {
          const canDelete =
            role === "revisor" &&
            t.revisor_id &&
            t.revisor_id === currentUserId;
          const description = getVisibleDescription(t.description);
          const files = parseSubmissionFiles(t);
          const evidenceCount = files.length;
          const hasEvidence = hasDeliveryEvidence(t);
          const statusColor = getStatusDot(t);
          const statusLabel = getTaskStatusLabel(t);

          return (
            <article
              key={t.id}
              className="group relative flex flex-col rounded-lg border border-[#dfe7f3] bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[box-shadow,transform,border-color] duration-150 hover:-translate-y-px hover:border-[#9FC2FF] hover:shadow-[0_6px_16px_rgba(0,51,115,0.10)] dark:border-zinc-800 dark:bg-zinc-950"
            >
              <button
                type="button"
                onClick={() => {
                  resetModalState();
                  setOpenId(t.id);
                }}
                className="flex w-full flex-1 flex-col gap-2.5 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#003373]/30"
              >
                <span
                  className="inline-flex w-fit max-w-full items-center gap-1.5 truncate rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: statusColor }}
                  title={statusLabel}
                >
                  {statusLabel}
                </span>

                <div className="flex items-start gap-2">
                  <StatusCheck t={t} />
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#1b2330] dark:text-zinc-50">
                      {t.title ?? "Sin título"}
                    </h3>
                    {description ? (
                      <p className="mt-1 line-clamp-1 text-[11px] leading-4 text-[#6b7280] dark:text-zinc-400">
                        {description}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-auto flex items-center gap-1.5 pt-0.5">
                  <PriorityFlag priority={t.priority} />

                  <span
                    className={[
                      "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium",
                      getDueTone(t.due_at, t.status),
                      "bg-[#f4f5f7] dark:bg-zinc-900",
                    ].join(" ")}
                    title="Fecha límite"
                  >
                    <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
                      <path d="M2.5 6.5h11M5.5 2.5v2M10.5 2.5v2" strokeLinecap="round" />
                    </svg>
                    {formatShortDate(t.due_at) || "—"}
                  </span>

                  {hasEvidence ? (
                    <span
                      className="inline-flex items-center gap-0.5 rounded bg-[#EAF0FB] px-1.5 py-0.5 text-[10px] font-medium text-[#003373] dark:bg-[#003373]/25 dark:text-[#9FC2FF]"
                      title="Evidencias"
                    >
                      <DocumentIcon className="h-3 w-3" />
                      {evidenceCount > 0 ? evidenceCount : 1}
                    </span>
                  ) : null}

                  <Avatar
                    src={t.avatar_url}
                    alt={t.assigned_to_email ?? "Asignado"}
                    initials={
                      t.assigned_to_email
                        ? initialsFromEmail(t.assigned_to_email)
                        : "??"
                    }
                    className="ml-auto h-6 w-6 text-[9px] ring-2 ring-white dark:ring-zinc-950"
                  />
                </div>
              </button>

              {canDelete ? (
                <form
                  action={onDelete}
                  className="absolute right-1.5 top-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                  onSubmit={(e) => {
                    e.stopPropagation();
                    const ok = window.confirm(
                      "¿Estás seguro de que deseas eliminar esta asignación? Esta acción no se puede deshacer."
                    );
                    if (!ok) e.preventDefault();
                  }}
                >
                  <input type="hidden" name="assignment_id" value={t.id} />
                  <button
                    type="submit"
                    title="Eliminar"
                    aria-label="Eliminar asignación"
                    className="grid h-6 w-6 place-items-center rounded-md bg-white text-[#5f6775] shadow-sm ring-1 ring-[#dfe7f3] hover:bg-[#EAF0FB] hover:text-[#003373] dark:bg-zinc-900 dark:ring-zinc-700 dark:text-zinc-300"
                  >
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                      <path strokeLinecap="round" d="M3 4.5h10M6.5 4.5V3.5h3v1M5.5 4.5l.5 8h4l.5-8" />
                    </svg>
                  </button>
                </form>
              ) : null}
            </article>
          );
        })}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#071628]/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-5"
          onClick={() => setOpenId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selected.title ?? "Detalle de tarea"}
            className="my-0 flex h-[min(100dvh,920px)] w-full max-w-[1080px] flex-col overflow-hidden rounded-none border border-[#d7e2f0] bg-white shadow-[0_28px_90px_rgba(0,51,115,0.32)] sm:my-auto sm:h-auto sm:max-h-[min(92dvh,860px)] sm:rounded-2xl dark:border-zinc-800 dark:bg-zinc-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e8edf5] px-4 py-2.5 sm:px-5 dark:border-zinc-800">
              <div className="flex min-w-0 items-center gap-2 text-[12px] text-[#6b7280]">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#EAF0FB] px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#003373]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#009ADD]" />
                  Task
                </span>
                <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-[#b0b8c4]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path strokeLinecap="round" d="M6 3.5 10.5 8 6 12.5" />
                </svg>
                <span className="truncate font-medium text-[#1b2330] dark:text-zinc-200">
                  {selected.title ?? "Sin título"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Avatar
                  src={selected.avatar_url}
                  alt={selected.assigned_to_email ?? "Asignado"}
                  initials={
                    selected.assigned_to_email
                      ? initialsFromEmail(selected.assigned_to_email)
                      : "??"
                  }
                  className="h-7 w-7 text-[9px] ring-2 ring-[#EAF0FB]"
                />
                <button
                  type="button"
                  onClick={() => setOpenId(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6b7280] transition-colors hover:bg-[#EAF0FB] hover:text-[#003373] dark:hover:bg-zinc-800"
                  aria-label="Cerrar"
                >
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4">
                    <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white px-4 py-5 sm:px-7 dark:bg-zinc-950">
                <div className="flex items-start gap-3">
                  <StatusCheck t={selected} />
                  <h2 className="min-w-0 flex-1 text-[24px] font-semibold leading-[1.25] tracking-[-0.03em] text-[#101828] dark:text-zinc-50">
                    {selected.title ?? "Sin título"}
                  </h2>
                </div>

                <div className="mt-7">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="text-[12px] font-semibold text-[#344054]">Descripción</span>
                    <span className="h-px flex-1 bg-[#eef2f7] dark:bg-zinc-800" />
                  </div>
                  <div className="rounded-xl border border-[#eef2f7] bg-[#fafbfd] px-4 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                    <div className="whitespace-pre-wrap text-[14px] leading-6 text-[#3f4754] dark:text-zinc-300">
                      {visibleDescription ?? "Sin instrucciones."}
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 pb-3">
              {role === "revisor" && (
                <div className="rounded-xl border border-[#eef2f7] bg-[#fafbfd] p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#344054]">Revisión</span>
                    <span
                      className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white"
                      style={{ backgroundColor: getStatusDot(selected) }}
                    >
                      {getTaskStatusLabel(selected)}
                    </span>
                  </div>
                  {onMarkCompleted &&
                    selectedHasDelivery &&
                    !isCompleted(selected.status) ? (
                      <form action={onMarkCompleted} className="mt-1">
                        <input
                          type="hidden"
                          name="assignment_id"
                          value={selected.id}
                        />
                        <SubmitButton
                          label="Marcar como completada"
                          pendingLabel="Aprobando…"
                        />
                      </form>
                    ) : (
                      <div className="text-sm leading-5 text-[#5f6775] dark:text-zinc-300">
                        {isCompleted(selected.status)
                          ? isCompletedLate(selected)
                            ? "Completada fuera de la fecha límite por el supervisor."
                            : "Completada por el supervisor."
                          : selectedHasDelivery
                            ? isDeliveredLate(selected)
                              ? "Entregada fuera de la fecha límite — pendiente de tu aprobación."
                              : "Entregada — pendiente de tu aprobación."
                            : "Aún pendiente de entrega."}
                      </div>
                    )}
                </div>
              )}

              {role === "revisor" &&
                onReturnToPending &&
                selectedHasDelivery &&
                !isCompleted(selected.status) && (
                  <div className="rounded-lg border border-[#e8edf5] bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="text-sm font-semibold text-[#1b2330] dark:text-zinc-100">
                      ¿La entrega no es correcta?
                    </div>
                    <p className="mt-1 text-xs text-[#5f6775] dark:text-zinc-400">
                      Regresa la actividad a pendiente para que el supervisor la
                      vuelva a entregar. Se conserva la evidencia y se le notifica
                      el motivo.
                    </p>
                    <form
                      key={selected.id}
                      className="mt-3 grid gap-3"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (isReturning) return;
                        const reason = returnReason.trim();
                        if (!reason) {
                          sileo.error({ title: "Escribe el motivo de la devolución." });
                          return;
                        }
                        setIsReturning(true);
                        try {
                          const fd = new FormData();
                          fd.set("assignment_id", selected.id);
                          fd.set("reason", reason);
                          const res = await onReturnToPending(fd);
                          if (!res.ok) {
                            sileo.error({ title: res.error });
                            return;
                          }
                          setReturnReason("");
                          sileo.success({
                            title: res.notified
                              ? "Actividad devuelta y supervisor notificado"
                              : "Actividad devuelta a pendiente",
                          });
                          setOpenId(null);
                          router.refresh();
                        } finally {
                          setIsReturning(false);
                        }
                      }}
                    >
                      <textarea
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        rows={3}
                        required
                        placeholder="Explica qué falta o está incorrecto…"
                        className="resize-none rounded-md border border-[#dfe7f3] bg-[#f8f9fb] px-3 py-2 text-sm text-[#1b2330] outline-none focus:ring-2 focus:ring-[#003373]/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                      />
                      <button
                        type="submit"
                        disabled={isReturning}
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#003373] bg-white px-4 text-sm font-semibold text-[#003373] hover:bg-[#EAF0FB] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isReturning ? (
                          <>
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                              className="h-4 w-4 animate-spin"
                            >
                              <circle
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="3"
                                className="opacity-25"
                              />
                              <path
                                d="M22 12a10 10 0 0 1-10 10"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                              />
                            </svg>
                            Devolviendo…
                          </>
                        ) : (
                          "Regresar a pendiente"
                        )}
                      </button>
                    </form>
                  </div>
                )}

              {role === "revisor" && onUpdateAssignment && (
                <div className="rounded-lg border border-[#e8edf5] bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-sm font-semibold text-[#1b2330] dark:text-zinc-50">
                    Editar asignación
                  </div>
                  <p className="mt-1 text-xs text-[#5f6775] dark:text-zinc-400">
                    Ajusta la prioridad o la fecha de entrega de esta tarea.
                  </p>
                  <form
                    key={selected.id}
                    className="mt-3 grid gap-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (isSavingEdit) return;
                      const form = e.currentTarget;
                      const fd = new FormData(form);
                      setIsSavingEdit(true);
                      try {
                        const res = await onUpdateAssignment(fd);
                        if (!res.ok) {
                          throw new Error(res.error || "No se pudo actualizar la asignación.");
                        }
                        sileo.success({
                          title: "Tarea actualizada",
                          description: "Se guardaron la prioridad y la fecha de entrega.",
                        });
                        setOpenId(null);
                        router.refresh();
                      } catch (err) {
                        sileo.error({
                          title: "Error al actualizar",
                          description:
                            err instanceof Error ? err.message : "Inténtalo de nuevo.",
                        });
                      } finally {
                        setIsSavingEdit(false);
                      }
                    }}
                  >
                    <input
                      type="hidden"
                      name="assignment_id"
                      value={selected.id}
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-[#5f6775] dark:text-zinc-400">
                          Prioridad
                        </span>
                        <select
                          name="priority"
                          defaultValue={getPriorityOptionValue(selected.priority)}
                          className="h-10 rounded-md border border-[#dfe7f3] bg-[#f8f9fb] px-3 text-sm text-[#1b2330] outline-none focus:ring-2 focus:ring-[#003373]/25 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
                        >
                          <option value="Urgente">Urgente</option>
                          <option value="Medio">Medio</option>
                          <option value="No Urgente">No Urgente</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-sm">
                        <span className="text-[#5f6775] dark:text-zinc-400">
                          Fecha de entrega
                        </span>
                        <input
                          type="date"
                          name="due_at"
                          required
                          defaultValue={toDateInputValue(selected.due_at)}
                          className="h-10 rounded-md border border-[#dfe7f3] bg-[#f8f9fb] px-3 text-sm text-[#1b2330] outline-none focus:ring-2 focus:ring-[#003373]/25 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={isSavingEdit}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#003373] px-4 text-sm font-semibold text-white hover:bg-[#0A4A9E] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSavingEdit ? (
                        <>
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                            className="h-4 w-4 animate-spin"
                          >
                            <circle
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="3"
                              className="opacity-25"
                            />
                            <path
                              d="M22 12a10 10 0 0 1-10 10"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                            />
                          </svg>
                          Guardando…
                        </>
                      ) : (
                        "Guardar cambios"
                      )}
                    </button>
                  </form>
                </div>
              )}

              {role === "usuario" && (
                <div className="rounded-lg border border-[#e8edf5] bg-[#f8f9fb] p-3 dark:border-zinc-800 dark:bg-zinc-900/40">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                    Estado de tu entrega
                  </div>
                  <div className="mt-1.5 text-sm text-[#3f4754] dark:text-zinc-300">
                    {selectedHasDelivery
                      ? "Tu PDF ya está guardado y el revisor puede revisarlo."
                      : "Aún no has subido una entrega para esta tarea."}
                  </div>
                </div>
              )}

              {selectedHasDelivery && (
                <div className="rounded-lg border border-[#e8edf5] bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                    Evidencia de cumplimiento
                  </div>
                  <div className="mt-1 text-xs text-[#5f6775] dark:text-zinc-400">
                    {submittedByLabel ? `Enviado por ${submittedByLabel}` : "Documento PDF"}
                    {submittedAtLabel
                      ? ` · ${formatShortDate(submittedAtLabel)}`
                      : ""}
                  </div>

                  {deliveryFiles.length > 0 && (
                    <div className="mt-3 grid gap-1.5">
                      {deliveryFiles.map((f, idx) => (
                        <div
                          key={`${f.path}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-md border border-[#e8edf5] bg-[#f8f9fb] px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/40"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#EAF0FB] text-[#003373] ring-1 ring-inset ring-[#c9d9f5]">
                              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="h-4 w-4">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M14 2v6h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                <path d="M9 15h6M9 18h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                              </svg>
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-zinc-950 dark:text-zinc-50">
                                {f.name}
                              </div>
                              <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                Evidencia {idx + 1} · PDF
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <a
                              href={`${downloadBasePath}?assignment_id=${encodeURIComponent(selected!.id)}&idx=${encodeURIComponent(String(idx))}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Ver"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="h-3.5 w-3.5">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                              </svg>
                            </a>
                            <a
                              href={`${downloadBasePath}?assignment_id=${encodeURIComponent(selected!.id)}&idx=${encodeURIComponent(String(idx))}&disposition=attachment`}
                              title="Descargar"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                            >
                              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="h-3.5 w-3.5">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                <polyline points="7 10 12 15 17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                <line x1="12" y1="15" x2="12" y2="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                              </svg>
                            </a>
                            {role === "usuario" && (
                              <form action={onDeleteEvidence} className="inline">
                                <input type="hidden" name="assignment_id" value={selected!.id} />
                                <input type="hidden" name="file_path" value={f.path} />
                                <button
                                  type="submit"
                                  title="Eliminar"
                                  onClick={(e) => {
                                    if (!window.confirm(`¿Eliminar el archivo "${f.name}"?`)) {
                                      e.preventDefault();
                                    }
                                  }}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/40"
                                >
                                  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="h-3.5 w-3.5">
                                    <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                  </svg>
                                </button>
                              </form>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {role === "revisor" && (
                <div className="rounded-lg border border-[#e8edf5] bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                    Retroalimentación al supervisor
                  </div>
                  {selected.reviewer_comment && (
                    <div className="mt-2 rounded-md border border-[#e8edf5] bg-[#f8f9fb] px-3 py-2 text-xs text-[#5f6775] dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
                      <span className="font-medium text-[#1b2330] dark:text-zinc-300">
                        Último comentario enviado:
                      </span>{" "}
                      {selected.reviewer_comment}
                      {selected.reviewer_comment_at && (
                        <span> · {formatShortDate(selected.reviewer_comment_at)}</span>
                      )}
                    </div>
                  )}
                  <form key={selected.id} action={onSaveComment} className="mt-2 grid gap-3">
                    <input
                      type="hidden"
                      name="assignment_id"
                      value={selected.id}
                    />
                    <textarea
                      name="comment"
                      rows={3}
                      required
                      defaultValue={selected.reviewer_comment ?? ""}
                      placeholder="Escribe un mensaje de retroalimentación para el supervisor…"
                      className="resize-none rounded-md border border-[#dfe7f3] bg-[#f8f9fb] px-3 py-2 text-sm text-[#1b2330] outline-none focus:ring-2 focus:ring-[#003373]/25 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <CommentSubmitButton
                      label={
                        selected.reviewer_comment
                          ? "Actualizar comentario"
                          : "Enviar comentario"
                      }
                      pendingLabel={
                        selected.reviewer_comment
                          ? "Actualizando..."
                          : "Enviando..."
                      }
                    />
                  </form>
                </div>
              )}

              {role === "usuario" && (
                <div className="rounded-lg border border-[#e8edf5] bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                    Retroalimentación del revisor
                  </div>
                  {selected.reviewer_comment ? (
                    <div className="mt-2">
                      <p className="whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300">
                        {selected.reviewer_comment}
                      </p>
                      {selected.reviewer_comment_at && (
                        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                          Enviado el {formatShortDate(selected.reviewer_comment_at)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                      Aún no hay comentarios del revisor para esta tarea.
                    </p>
                  )}
                </div>
              )}

                {role === "usuario" && (
                  <section>
                    {deliveryFiles.length < MAX_EVIDENCE_FILES && (
                    <>
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                      Subir evidencias
                    </h3>
                    <div className="mt-2 rounded-lg border border-[#e8edf5] bg-[#f8f9fb] p-3 dark:border-zinc-800 dark:bg-zinc-900/30">
                      <form
                        className="grid gap-3"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (isUploading || selectedFiles.length === 0) return;
                          setIsUploading(true);

                          let toastId: string | null = null;
                          const updateProgress = (description: string) => {
                            if (toastId) sileo.dismiss(toastId);
                            toastId = sileo.show({
                              type: "loading",
                              title: "Subiendo evidencias",
                              description,
                              duration: null,
                            });
                          };
                          updateProgress(
                            `Preparando ${selectedFiles.length} archivo${selectedFiles.length === 1 ? "" : "s"}…`
                          );

                          const finishSuccess = () => {
                            if (toastId) sileo.dismiss(toastId);
                            sileo.success({
                              title: "Entrega enviada",
                              description: "Tu evidencia se registró correctamente.",
                            });
                            setSelectedFiles([]);
                            setIsUploading(false);
                            setOpenId(null);
                            router.refresh();
                          };

                          try {
                            const supabase = createClient();
                            const ts = Date.now();
                            const folderPath = `entregas/${currentUserId}/${selected.id}`;
                            const uploadedPaths: string[] = [];

                            for (let i = 0; i < selectedFiles.length; i++) {
                              const file = selectedFiles[i];
                              updateProgress(
                                `Subiendo ${i + 1}/${selectedFiles.length}: ${file.name}`
                              );

                              const rawName = file.name || "evidencia.pdf";
                              const dot = rawName.lastIndexOf(".");
                              const stem = dot > 0 ? rawName.slice(0, dot) : rawName;
                              const ext = dot > 0 ? rawName.slice(dot) : ".pdf";
                              const safeName = `${stem}-${ts}-${i + 1}${ext}`;
                              const objectPath = `${folderPath}/${safeName}`;

                              const { error } = await supabase.storage
                                .from("asignaciones")
                                .upload(objectPath, file, {
                                  contentType: "application/pdf",
                                  upsert: true,
                                });

                              if (error) throw error;
                              uploadedPaths.push(objectPath);
                            }

                            updateProgress("Procesando entrega…");
                            const fd = new FormData();
                            fd.set("assignment_id", selected.id);
                            fd.set("uploaded_paths", JSON.stringify(uploadedPaths));
                            await onSubmit(fd);
                            // Éxito: limpiar estado, cerrar modal y refrescar
                            finishSuccess();
                          } catch (err) {
                            // Next.js redirect lanza un error especial; no lo tratamos
                            // como error de subida si es un redirect exitoso.
                            const isRedirect =
                              err instanceof Error &&
                              (err.message.includes("NEXT_REDIRECT") ||
                                (err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT"));
                            if (isRedirect) {
                              finishSuccess();
                              return;
                            }
                            const msg = err instanceof Error ? err.message : "Error al subir archivos.";
                            if (toastId) sileo.dismiss(toastId);
                            sileo.error({ title: "Error al subir", description: msg });
                            setIsUploading(false);
                          }
                        }}
                      >
                        <input
                          type="hidden"
                          name="assignment_id"
                          value={selected.id}
                        />
                        <div className="grid gap-2">
                          <label className="group relative block cursor-pointer rounded-lg border-2 border-dashed border-[#9FC2FF] bg-white px-4 py-6 text-center transition-colors hover:border-[#009ADD] hover:bg-[#EAF0FB]/40 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-[#009ADD] dark:hover:bg-zinc-900/40">
                            <input
                              ref={fileInputRef}
                              name="files"
                              type="file"
                              accept="application/pdf,.pdf"
                              multiple
                              required
                              onChange={(e) => {
                                const fileList = e.target.files;
                                const files = fileList
                                  ? Array.from(fileList)
                                  : [];
                                const remaining = MAX_EVIDENCE_FILES - deliveryFiles.length;
                                if (files.length > remaining) {
                                  setSelectedFiles([]);
                                  sileo.error({
                                    title: "Demasiados archivos",
                                    description: `Solo puedes subir ${remaining} archivo${remaining === 1 ? "" : "s"} más (ya tienes ${deliveryFiles.length} de ${MAX_EVIDENCE_FILES}).`,
                                  });
                                  return;
                                }
                                const tooBig = files.find(
                                  (f) => f.size > MAX_SUBMISSION_SIZE_BYTES
                                );
                                if (tooBig) {
                                  setSelectedFiles([]);
                                  sileo.error({
                                    title: "Archivo demasiado grande",
                                    description: `El archivo ${tooBig.name} supera los 10 MB. Reduce su tamaño.`,
                                  });
                                  return;
                                }
                                const badMime = files.find((f) => {
                                  const n = (f.name || "").toLowerCase();
                                  const t = (f.type || "").toLowerCase();
                                  return (
                                    !n.endsWith(".pdf") &&
                                    !t.includes("pdf") &&
                                    t !== "application/octet-stream"
                                  );
                                });
                                if (badMime) {
                                  setSelectedFiles([]);
                                  sileo.error({
                                    title: "Formato no válido",
                                    description: `El archivo "${badMime.name}" no es un PDF. Selecciona solo archivos .pdf.`,
                                  });
                                  return;
                                }
                                setSelectedFiles(files);
                              }}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                            <DocumentIcon className="mx-auto h-7 w-7 text-zinc-400 group-hover:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300" />
                            <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-100">
                              Haz clic para seleccionar los PDFs
                            </p>
                            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-500">
                              PDF · {MAX_EVIDENCE_FILES - deliveryFiles.length} de {MAX_EVIDENCE_FILES} espacios · 10 MB
                              máximo cada uno
                            </p>
                          </label>

                          {selectedFiles.length > 0 && (
                            <ul className="mt-2 grid gap-2">
                              {selectedFiles.map((file, idx) => (
                                <li
                                  key={`${file.name}-${file.size}-${idx}`}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <DocumentIcon className="h-5 w-5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                                        {file.name}
                                      </p>
                                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                        {formatFileSize(file.size)}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeSelectedFile(idx)}
                                    className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
                                  >
                                    Quitar
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={selectedFiles.length === 0 || isUploading}
                          className={[
                            "inline-flex h-10 w-full items-center justify-center rounded-md px-4 text-sm font-semibold text-white shadow-sm transition-colors",
                            selectedFiles.length === 0 || isUploading
                              ? "cursor-not-allowed bg-[#9FC2FF] hover:bg-[#9FC2FF]"
                              : "bg-[#003373] hover:bg-[#0A4A9E]",
                          ].join(" ")}
                        >
                          {isUploading
                            ? "Subiendo..."
                            : selectedHasDelivery || isCompleted(selected.status)
                              ? "Actualizar entrega"
                              : "Enviar entrega"}
                        </button>
                      </form>
                    </div>
                    </>
                    )}
                  </section>
                )}

                {role === "revisor" &&
                  selected.revisor_id &&
                  selected.revisor_id === currentUserId && (
                    <section>
                      <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-red-600 dark:text-red-400">
                        Zona de peligro
                      </h3>
                      <div className="mt-3 rounded-2xl border border-red-200 bg-red-50/60 p-5 dark:border-red-900/40 dark:bg-red-950/20">
                        <p className="text-sm font-semibold text-red-900 dark:text-red-100">
                          Eliminar asignación
                        </p>
                        <p className="mt-1 text-sm text-red-800/90 dark:text-red-200/90">
                          Elimina esta actividad y su evidencia de forma
                          permanente. No se puede deshacer.
                        </p>
                        <form
                          action={onDelete}
                          onSubmit={(e) => {
                            const ok = window.confirm(
                              "¿Estás seguro de que deseas eliminar esta asignación? Esta acción no se puede deshacer."
                            );
                            if (!ok) e.preventDefault();
                          }}
                          className="mt-4"
                        >
                          <input
                            type="hidden"
                            name="assignment_id"
                            value={selected.id}
                          />
                          <button
                            type="submit"
                            className="inline-flex h-10 w-full items-center justify-center rounded-md border border-red-200 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-100 dark:border-red-900/40 dark:bg-black dark:text-red-300 dark:hover:bg-red-950/40"
                          >
                            Eliminar asignación
                          </button>
                        </form>
                      </div>
                    </section>
                  )}
                </div>
              </div>

              <aside className="shrink-0 overflow-y-auto border-t border-[#e8edf5] bg-[#f7f9fc] px-3 py-4 lg:w-[300px] lg:border-l lg:border-t-0 dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="mb-2 px-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                  Detalles
                </p>

                <div className="space-y-0.5">
                  <PropertyRow label="Estado">
                    <span
                      className="inline-flex rounded px-2 py-0.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: getStatusDot(selected) }}
                    >
                      {getTaskStatusLabel(selected)}
                    </span>
                  </PropertyRow>

                  <PropertyRow label="Asignado">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar
                        src={selected.avatar_url}
                        alt={selected.assigned_to_email ?? "Asignado"}
                        initials={
                          selected.assigned_to_email
                            ? initialsFromEmail(selected.assigned_to_email)
                            : "??"
                        }
                        className="h-6 w-6 text-[8px]"
                      />
                      <span className="truncate text-[12px] font-medium text-[#1b2330] dark:text-zinc-100">
                        {selected.assigned_to_email ?? "Sin asignar"}
                      </span>
                    </div>
                  </PropertyRow>

                  <PropertyRow
                    label={
                      isTaskCompleted(selected.status) || selected.reviewer_comment
                        ? "Calificó"
                        : "Revisor"
                    }
                  >
                    {selected.revisor_id ||
                    selected.revisor_display_name ||
                    selected.revisor_email ? (
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar
                          src={selected.revisor_avatar_url}
                          alt={
                            selected.revisor_display_name ??
                            selected.revisor_email ??
                            "Revisor"
                          }
                          initials={
                            selected.revisor_display_name ||
                            selected.revisor_email ||
                            "RV"
                          }
                          className="h-6 w-6 text-[8px]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-[#1b2330] dark:text-zinc-100">
                            {selected.revisor_display_name ??
                              selected.revisor_email ??
                              "Revisor"}
                          </p>
                          {selected.revisor_email &&
                          selected.revisor_display_name &&
                          selected.revisor_email !==
                            selected.revisor_display_name.toLowerCase() ? (
                            <p className="truncate text-[10px] text-[#8b93a1]">
                              {selected.revisor_email}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[12px] font-medium text-[#8b93a1]">
                        Sin revisor
                      </span>
                    )}
                  </PropertyRow>

                  <PropertyRow label="Prioridad">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1b2330] dark:text-zinc-100">
                      <PriorityFlag priority={selected.priority} />
                      {getPriorityOptionValue(selected.priority)}
                    </span>
                  </PropertyRow>

                  <PropertyRow label="Fecha límite">
                    <span
                      className={[
                        "text-[12px] font-semibold",
                        getDueTone(selected.due_at, selected.status),
                      ].join(" ")}
                    >
                      {formatShortDate(selected.due_at) || "Sin fecha"}
                    </span>
                  </PropertyRow>

                  <PropertyRow label="Evidencias">
                    <span className="text-[12px] font-semibold text-[#003373]">
                      {hasDeliveryEvidence(selected)
                        ? deliveryFiles.length > 0
                          ? `${deliveryFiles.length} archivo${deliveryFiles.length === 1 ? "" : "s"}`
                          : "Adjunto"
                        : "Ninguna"}
                    </span>
                  </PropertyRow>
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
