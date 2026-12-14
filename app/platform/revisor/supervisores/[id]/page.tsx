import { PlatformShell } from "@/app/platform/platform-shell";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  buildSections,
  strongCheckIsRevisor,
  type UserRole,
} from "@/lib/platform-roles";
import { safeListUsers } from "@/lib/safe-auth";
import { isSchemaMismatchPostgres } from "@/lib/submission-files";
import { MonthSwitcher } from "@/components/ui/icave-analytics";
import { TaskProgressRow } from "../task-progress-row";
import {
  MONTH_LABELS,
  classifyStatus,
  deriveDisplayName,
  getMonthRange,
  monthKey,
  normalizeEmail,
  parseMonthKey,
  type StatusBucket,
} from "../shared";

export const revalidate = 30;

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const DEFAULT_AVATAR_BUCKET = "avatars";
const AVATAR_EXPIRES_SECONDS = 60 * 60;
const BASE_PATH = "/platform/revisor/supervisores";

const STATUS_META: Record<StatusBucket, { label: string; color: string; bg: string }> = {
  completadas: { label: "Completada", color: "#0A4A9E", bg: "#EAF0FB" },
  entregadas: { label: "Entregada", color: "#009ADD", bg: "#e8f7fc" },
  pendientes: { label: "Pendiente", color: "#5f6775", bg: "#f4f5f7" },
};

const ASSIGNMENT_SELECTS = [
  "id, title, description, status, priority, created_at, due_at, submitted_at, completed_at",
  "id, title, description, status, priority, created_at, due_at, submitted_at",
  "id, title, status, priority, created_at, due_at, submitted_at, completed_at",
  "id, title, status, priority, created_at, due_at, submitted_at",
  "id, title, status, created_at, due_at, submitted_at",
];

type AsignacionRow = {
  id?: unknown;
  title?: unknown;
  description?: unknown;
  status?: unknown;
  priority?: unknown;
  created_at?: unknown;
  due_at?: unknown;
  submitted_at?: unknown;
  completed_at?: unknown;
};

type ProfileLookupRow = {
  id?: unknown;
  user_id?: unknown;
  email?: unknown;
};

function getSearchParam(
  sp: Record<string, string | string[] | undefined>,
  key: string
) {
  const value = sp[key];
  return typeof value === "string" ? value : undefined;
}

function toDate(v: unknown): Date | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtDate(v: unknown): string {
  const d = toDate(v);
  if (!d) return "—";
  const day = d.toLocaleDateString("en-GB", { day: "2-digit", timeZone: "UTC" });
  const month = d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
  const year = d.toLocaleDateString("en-GB", { year: "numeric", timeZone: "UTC" });
  return `${day} ${month} ${year}`;
}

function displayDate(row: AsignacionRow, bucket: StatusBucket) {
  if (bucket === "completadas") {
    return fmtDate(row.completed_at ?? row.submitted_at ?? row.due_at ?? row.created_at);
  }
  if (bucket === "entregadas") {
    return fmtDate(row.submitted_at ?? row.due_at ?? row.created_at);
  }
  return fmtDate(row.due_at ?? row.created_at);
}

/** Texto legible del estado tal como viene en la base, sin inventar valores. */
function statusLabel(raw: unknown, bucket: StatusBucket): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return STATUS_META[bucket].label;
  return s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function priorityLabel(raw: unknown): string {
  const p = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!p) return "—";
  if (p.includes("urg") && !p.includes("no urg")) return "Urgente";
  if (p.includes("no urg")) return "No urgente";
  if (p.includes("med")) return "Medio";
  return raw && typeof raw === "string" ? raw : "—";
}

function buildTaskDetailHref(assignmentId: string, monthValue: string) {
  return `/platform/revisor/task?month=${encodeURIComponent(monthValue)}&assignment_id=${encodeURIComponent(assignmentId)}`;
}

function KpiTile({
  label,
  value,
  accent = "#003373",
}: {
  label: string;
  value: number;
  accent?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/60 bg-white px-4 py-3 shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          {label}
        </span>
      </div>
      <p className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.04em] text-[#141414]">
        {value}
      </p>
    </div>
  );
}

export default async function SupervisorDetallePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  if (
    !url ||
    !anonKey ||
    url.includes("__REPLACE_ME__") ||
    anonKey.includes("__REPLACE_ME__")
  ) {
    return redirect(
      "/?error=" + encodeURIComponent("Configura Supabase primero (env vars).")
    );
  }

  const supabase = await createClient();

  let user: { id: string; email?: string | null; user_metadata?: unknown } | null = null;
  try {
    const resp = await supabase.auth.getUser();
    if (!resp.error && resp.data?.user) {
      user = resp.data.user;
    } else if (resp.error) {
      console.warn("[supervisor-detalle] getUser error:", resp.error.message);
    }
  } catch (e) {
    console.warn(
      "[supervisor-detalle] getUser exception:",
      e instanceof Error ? e.message : String(e)
    );
  }

  if (!user) {
    return redirect("/");
  }

  let role: UserRole = "usuario";
  try {
    const strong = await strongCheckIsRevisor(supabase, user.id, {
      email: user.email ?? null,
    });
    role = strong.decidedRole;
  } catch (e) {
    console.warn(
      "[supervisor-detalle] strongCheckIsRevisor exception:",
      e instanceof Error ? e.message : String(e)
    );
    role = "usuario";
  }
  if (role !== "revisor") {
    return redirect(
      "/platform?error=" + encodeURIComponent("Esta sección es sólo para revisores.")
    );
  }
  const sections = buildSections(role);

  const { id: rawId } = await params;
  const sp = await searchParams;

  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const parsedMonth = parseMonthKey(getSearchParam(sp, "month"));
  const selectedYear = parsedMonth ? parsedMonth.year : currentYear;
  const selectedMonth0 = parsedMonth ? parsedMonth.month0Idx : now.getUTCMonth();
  const monthValue = monthKey(selectedYear, selectedMonth0);
  const { startISO, endISO } = getMonthRange(selectedYear, selectedMonth0);
  const monthLabel = `${MONTH_LABELS[selectedMonth0]} ${selectedYear}`;

  const admin =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
  const queryClient = admin ?? supabase;

  // -------------------------------------------------------------------
  // Identidad del supervisor: el parámetro puede ser su correo o su id.
  // -------------------------------------------------------------------
  const key = (rawId ?? "").trim();
  const keyWithoutGhostPrefix = key.startsWith("ghost:") ? key.slice(6).trim() : key;
  const keyAsEmail = keyWithoutGhostPrefix.includes("@")
    ? normalizeEmail(keyWithoutGhostPrefix)
    : "";

  const directory = await safeListUsers({ perPage: 1000, label: "supervisores:detalle" });
  const directoryUser =
    directory.find(
      (u) =>
        (keyAsEmail !== "" && normalizeEmail(u.email) === keyAsEmail) ||
        u.id === key ||
        u.id === keyWithoutGhostPrefix
    ) ?? null;

  let profileUser: ProfileLookupRow | null = null;
  try {
    const q = await queryClient
      .from("profiles")
      .select("id, user_id, email")
      .limit(2000);
    if (!q.error) {
      const profiles = (q.data ?? []) as ProfileLookupRow[];
      profileUser =
        profiles.find((p) => {
          const profileId = typeof p.id === "string" ? p.id.trim() : "";
          const profileUserId = typeof p.user_id === "string" ? p.user_id.trim() : "";
          const profileEmail = normalizeEmail(typeof p.email === "string" ? p.email : null);
          return (
            (keyAsEmail !== "" && profileEmail === keyAsEmail) ||
            profileId === key ||
            profileUserId === key ||
            profileId === keyWithoutGhostPrefix ||
            profileUserId === keyWithoutGhostPrefix
          );
        }) ?? null;
    }
  } catch {
    /* profiles es opcional */
  }

  const email =
    keyAsEmail ||
    normalizeEmail(directoryUser?.email) ||
    normalizeEmail(typeof profileUser?.email === "string" ? profileUser.email : null);
  const metadata = directoryUser?.user_metadata ?? {};
  const displayName = deriveDisplayName(email || directoryUser?.email, metadata);

  let avatarUrl: string | null = null;
  const avatarBucket =
    typeof metadata.avatar_bucket === "string" && metadata.avatar_bucket.trim()
      ? metadata.avatar_bucket.trim()
      : DEFAULT_AVATAR_BUCKET;
  const avatarPath =
    typeof metadata.avatar_path === "string" && metadata.avatar_path.trim()
      ? metadata.avatar_path.trim()
      : "";
  if (admin && avatarPath) {
    try {
      const r = await admin.storage
        .from(avatarBucket)
        .createSignedUrl(avatarPath, AVATAR_EXPIRES_SECONDS);
      if (r?.data?.signedUrl && !r.error) avatarUrl = r.data.signedUrl;
    } catch {
      /* el Avatar cae a iniciales */
    }
  }
  if (!avatarUrl && typeof metadata.avatar_url === "string" && metadata.avatar_url.trim()) {
    avatarUrl = metadata.avatar_url.trim();
  }

  // -------------------------------------------------------------------
  // Asignaciones del supervisor, sólo del mes seleccionado.
  // -------------------------------------------------------------------
  let rows: AsignacionRow[] = [];
  let queryError = "";
  if (email) {
    for (const select of ASSIGNMENT_SELECTS) {
      try {
        const q = await queryClient
          .from("asignaciones")
          .select(select)
          .eq("assigned_to_email", email)
          .gte("created_at", startISO)
          .lt("created_at", endISO)
          .order("due_at", { ascending: true, nullsFirst: false })
          .limit(2000);
        if (!q.error) {
          rows = (q.data ?? []) as unknown as AsignacionRow[];
          queryError = "";
          break;
        }
        queryError = q.error.message;
        if (!isSchemaMismatchPostgres(q.error)) {
          console.warn("[supervisor-detalle] asignaciones error:", q.error.message);
          break;
        }
      } catch (e) {
        queryError = e instanceof Error ? e.message : String(e);
        console.warn("[supervisor-detalle] asignaciones exception:", queryError);
        break;
      }
    }
  }

  const total = rows.length;
  const stats = rows.reduce(
    (acc, row) => {
      const bucket = classifyStatus(row.status);
      acc[bucket] += 1;
      return acc;
    },
    { completadas: 0, entregadas: 0, pendientes: 0 } as Record<StatusBucket, number>
  );

  const atrasadas = rows.filter((row) => {
    const bucket = classifyStatus(row.status);
    if (bucket === "completadas") return false;
    const due = toDate(row.due_at);
    return due ? now.getTime() > due.getTime() : false;
  }).length;

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <div className="-m-4 min-h-[calc(100dvh-2rem)] bg-[#f4f5f7] p-3 pl-12 text-[#141414] md:p-4 md:pl-4">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-3">
          <Link
            href={`${BASE_PATH}?month=${encodeURIComponent(monthValue)}`}
            className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-[#003373] transition-colors hover:text-[#0A4A9E]"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Volver a supervisores
          </Link>

          <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/60 bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar
                src={avatarUrl}
                alt={displayName}
                initials={displayName || (email || undefined)}
                className="h-14 w-14 text-lg ring-2 ring-[#EAF0FB]"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  Entrega de actividades
                </p>
                <h1 className="truncate text-xl font-semibold tracking-[-0.03em] text-[#141414]">
                  {displayName}
                </h1>
                <p className="mt-0.5 truncate text-sm text-[#5f6775]">
                  {email || "Sin correo registrado"}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Mes seleccionado ·{" "}
                  <span className="font-semibold capitalize text-[#003373]">{monthLabel}</span>
                </p>
              </div>
            </div>
            <MonthSwitcher selectedMonth={monthValue} />
          </section>

          {!email ? (
            <div className="rounded-2xl border border-slate-200/60 bg-white px-6 py-16 text-center shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
              <h3 className="text-sm font-semibold text-[#141414]">
                No se pudo identificar a este supervisor
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#5f6775]">
                No tiene correo registrado ni existe en la lista de usuarios, así que no es
                posible consultar sus asignaciones.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <KpiTile label="Asignadas" value={total} accent="#003373" />
                <KpiTile label="Completadas" value={stats.completadas} accent="#0A4A9E" />
                <KpiTile label="Entregadas" value={stats.entregadas} accent="#009ADD" />
                <KpiTile label="Pendientes" value={stats.pendientes} accent="#9FC2FF" />
                <KpiTile label="Atrasadas" value={atrasadas} accent="#e11d48" />
              </div>

              {queryError && total === 0 ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  No se pudieron leer las asignaciones de este periodo.
                </div>
              ) : null}

              {total === 0 ? (
                <div className="rounded-2xl border border-slate-200/60 bg-white px-6 py-16 text-center shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
                  <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#EAF0FB] text-[#003373]">
                    <svg
                      className="h-7 w-7"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.5}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-[#141414]">
                    Sin tareas asignadas en {monthLabel}
                  </h3>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-[#5f6775]">
                    Este supervisor no tiene asignaciones creadas en el mes seleccionado.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {rows.map((row) => {
                    const bucket = classifyStatus(row.status);
                    const due = toDate(row.due_at);
                    const atrasada =
                      bucket !== "completadas" && due ? now.getTime() > due.getTime() : false;
                    const doneAt = toDate(row.completed_at) ?? toDate(row.submitted_at);
                    const extemporanea =
                      bucket === "completadas" && due && doneAt
                        ? doneAt.getTime() > due.getTime()
                        : false;

                    return (
                      <TaskProgressRow
                        key={String(row.id)}
                        title={
                          typeof row.title === "string" && row.title.trim()
                            ? row.title.trim()
                            : "Sin título"
                        }
                        href={buildTaskDetailHref(String(row.id ?? ""), monthValue)}
                        bucket={bucket}
                        statusLabel={statusLabel(row.status, bucket)}
                        dateLabel={displayDate(row, bucket)}
                        priorityLabel={priorityLabel(row.priority)}
                        atrasada={atrasada}
                        extemporanea={extemporanea}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </PlatformShell>
  );
}
