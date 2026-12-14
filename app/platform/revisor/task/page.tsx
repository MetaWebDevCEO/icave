import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TaskPageContent } from "@/app/platform/task/task-page-content";
import { updateAssignment } from "@/app/platform/task/update-assignment";
import { returnAssignmentToPending } from "@/app/platform/task/return-assignment";
import type { TaskRow } from "@/app/platform/task/task-board";
import {
  createClient as createSupabaseAdminClient,
  type PostgrestError,
  type SupabaseClient,
} from "@supabase/supabase-js";
import {
  buildSections,
  resolveRoleForUser,
  strongCheckIsRevisor,
} from "@/lib/platform-roles";
import {
  parseSubmissionFiles,
  isValidSubmissionPath,
  normalizeEmail as normalizeEmailUtil,
  listEvidenceInFolder,
  sortByMostRecentMonthFirst,
  type SubmissionFile,
} from "@/lib/submission-files";
import {
  attachAvatarsToAssignments,
  attachReviewersToAssignments,
  resolveAvatarUrlByEmail,
  resolveReviewerProfilesById,
} from "@/app/platform/task/resolve-avatars";
import { createPlatformNotification } from "@/lib/notificaciones";

export const revalidate = 60;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type AssignmentRow = TaskRow & { revisor_id?: string | null };

const BASE_PATH = "/platform/revisor/task";

function getSearchParam(
  sp: Record<string, string | string[] | undefined>,
  key: string
) {
  const value = sp[key];
  return typeof value === "string" ? value : undefined;
}

function normalizeEmail(value: string | null | undefined) {
  return normalizeEmailUtil(value);
}

function isSchemaMismatch(err: PostgrestError | null) {
  if (!err) return false;
  const code = (err as unknown as { code?: string } | null)?.code ?? "";
  const msg = (err.message ?? "").toLowerCase();
  return (
    code === "PGRST204" ||
    msg.includes("schema cache") ||
    msg.includes("could not find") ||
    msg.includes("does not exist") ||
    msg.includes("column")
  );
}

function upsertEntregaIntoDescription(
  description: string | null | undefined,
  objectPath: string,
  submittedByEmail: string,
  submittedAtISO: string
) {
  const input = String(description ?? "").trimEnd();
  const lines = input.length > 0 ? input.split(/\r?\n/) : [];
  const filtered = lines.filter((line) => {
    const normalized = line.trim().toLowerCase();
    if (normalized.startsWith("entrega:")) return false;
    if (normalized.startsWith("entregado por:")) return false;
    if (normalized.startsWith("entregado el:")) return false;
    return true;
  });

  const base = filtered.join("\n").trimEnd();
  const meta = [
    "Entrega: " + objectPath,
    "Entregado por: " + submittedByEmail,
    "Entregado el: " + submittedAtISO,
  ].join("\n");

  return base ? `${base}\n\n${meta}` : meta;
}

async function findSubmissionInStorage(
  client: SupabaseClient,
  ownerUserId: string,
  assignmentId: string
): Promise<SubmissionFile[] | null> {
  const files = await listEvidenceInFolder(
    client,
    "asignaciones",
    `entregas/${ownerUserId}/${assignmentId}`
  );
  if (files.length === 0) return null;
  return files;
}

async function bestEffortSyncSubmission(
  supabase: SupabaseClient,
  admin: SupabaseClient | null,
  assignmentId: string,
  description: string | null | undefined,
  files: SubmissionFile[],
  submittedByEmail?: string | null,
  submittedAtISO?: string | null
) {
  const validFiles = files.filter((f) => isValidSubmissionPath(f.path));
  if (validFiles.length === 0) {
    return null;
  }
  const syncedAt = submittedAtISO ?? new Date().toISOString();
  const primary = validFiles[0];
  const primaryPath = primary.path.trim().replace(/^\/+/, "");
  const mergedDescription = upsertEntregaIntoDescription(
    description,
    primaryPath,
    submittedByEmail ?? "supervisor",
    syncedAt
  );
  const filesJson = validFiles.map((f) => ({
    path: f.path.trim().replace(/^\/+/, ""),
    name: f.name,
    mime: f.mime ?? "application/pdf",
  }));

  const fullPayload: Record<string, unknown> = {
    status: "Entregada",
    description: mergedDescription,
    submission_path: primaryPath,
    submission_name: primary.name,
    submission_mime: primary.mime ?? "application/pdf",
    submission_files: filesJson,
    submitted_at: syncedAt,
    submitted_by_email: submittedByEmail ?? null,
  };

  const midPayload: Record<string, unknown> = {
    status: "Entregada",
    description: mergedDescription,
    submission_path: primaryPath,
    submission_files: filesJson,
    submitted_at: syncedAt,
    submitted_by_email: submittedByEmail ?? null,
  };

  const fallbackPayload: Record<string, unknown> = {
    status: "Entregada",
    description: mergedDescription,
  };

  const tryPayload = async (payload: Record<string, unknown>) => {
    const first = await supabase.from("asignaciones").update(payload).eq("id", assignmentId);
    if (!first.error) return null;
    if (!admin) return first.error;
    const second = await admin.from("asignaciones").update(payload).eq("id", assignmentId);
    return second.error;
  };

  let error = await tryPayload(fullPayload);
  if (isSchemaMismatch(error)) {
    error = await tryPayload(midPayload);
  }
  if (isSchemaMismatch(error)) {
    error = await tryPayload(fallbackPayload);
  }

  return error;
}

export default async function RevisorTaskPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || url.includes("__REPLACE_ME__") || anonKey.includes("__REPLACE_ME__")) {
    redirect("/?error=" + encodeURIComponent("Configura Supabase primero (env vars)."));
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/");

  const strongCheck = await strongCheckIsRevisor(supabase, user.id, {
    email: user.email ?? null,
  });
  const role = strongCheck.decidedRole;

  if (role !== "revisor") {
    redirect("/platform?error=" + encodeURIComponent("Esta sección es sólo para revisores."));
  }

  const sections = buildSections(role);
  const sp = await searchParams;
  const statusFilter = getSearchParam(sp, "status") ?? "all";
  const initialOpenId = getSearchParam(sp, "assignment_id") ?? undefined;

  const admin =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const selectFieldsBase =
    "id, created_at, status, title, description, due_at, priority, revisor_id, assigned_to_email";
  const selectFieldsMid =
    "id, created_at, status, title, description, due_at, priority, revisor_id, assigned_to_email, submission_path, submission_files, submission_mime, submitted_at, submitted_by_email";
  const selectFieldsExtended =
    "id, created_at, status, title, description, due_at, priority, revisor_id, assigned_to_email, submission_name, submission_path, submission_files, submission_mime, submitted_at, submitted_by_email";

  const fetchRevisor = async (client: SupabaseClient) => {
    const extended = await client
      .from("asignaciones")
      .select(selectFieldsExtended)
      .order("due_at", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(200);

    if (isSchemaMismatch(extended.error)) {
      const mid = await client
        .from("asignaciones")
        .select(selectFieldsMid)
        .order("due_at", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(200);

      if (!isSchemaMismatch(mid.error)) return mid;

      return client
        .from("asignaciones")
        .select(selectFieldsBase)
        .order("due_at", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(200);
    }

    return extended;
  };

  const fetchAssignmentById = async (client: SupabaseClient, assignmentId: string) => {
    const extended = await client
      .from("asignaciones")
      .select(selectFieldsExtended)
      .eq("id", assignmentId)
      .maybeSingle();

    if (isSchemaMismatch(extended.error)) {
      const mid = await client
        .from("asignaciones")
        .select(selectFieldsMid)
        .eq("id", assignmentId)
        .maybeSingle();

      if (!isSchemaMismatch(mid.error)) return mid;

      return client
        .from("asignaciones")
        .select(selectFieldsBase)
        .eq("id", assignmentId)
        .maybeSingle();
    }

    return extended;
  };

  let data: AssignmentRow[] | null = null;
  let error: PostgrestError | null = null;

  const preferredClient = admin ?? supabase;
  const result = await fetchRevisor(preferredClient);
  data = (result.data ?? []) as AssignmentRow[];
  error = result.error;

  if (
    (error || data.length === 0) &&
    admin &&
    preferredClient !== admin
  ) {
    const fallback = await fetchRevisor(admin);
    data = (fallback.data ?? []) as AssignmentRow[];
    error = fallback.error;
  }

  const rows = data ?? [];
  const needsStorageLookup = rows.some(
    (row) => parseSubmissionFiles(row).length === 0
  );

  if (needsStorageLookup && admin) {
    const storageClient = admin;
    let assignedUserIdByEmail = new Map<string, string>();
    try {
      const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      assignedUserIdByEmail = new Map(
        (listed.data?.users ?? [])
          .map((candidate) => [normalizeEmail(candidate.email), candidate.id] as const)
          .filter(([email]) => email.length > 0)
      );
    } catch {
      /* sin listUsers: usamos fallback de escaneo completo */
    }

    data = await Promise.all(
      rows.map(async (row) => {
        if (parseSubmissionFiles(row).length > 0) return row;

        let found: SubmissionFile[] | null = null;

        const ownerUserId = assignedUserIdByEmail.get(normalizeEmail(row.assigned_to_email));
        if (ownerUserId) {
          found = await findSubmissionInStorage(storageClient, ownerUserId, row.id);
        }

        // NOTA: se eliminó el escaneo brute-force de TODAS las carpetas de
        // entregas/ (O(assignments × users)) porque era el cuello de botella
        // principal. Si el ownerUserId no se pudo resolver, se muestra la
        // tarea sin evidencia.
        if (!found || found.length === 0) return row;

        const filesArr = found.filter((f) => isValidSubmissionPath(f.path));
        if (filesArr.length === 0) return row;
        const primaryPath = filesArr[0].path.trim().replace(/^\/+/, "");
        const primaryName = filesArr[0].name;
        const primaryMime = filesArr[0].mime ?? "application/pdf";
        const filesJson = filesArr.map((f) => ({
          path: f.path.trim().replace(/^\/+/, ""),
          name: f.name,
          mime: f.mime ?? "application/pdf",
        }));
        const statusWas = (row.status ?? "").trim();
        const statusIsOpen =
          statusWas.length === 0 ||
          statusWas.toLowerCase().includes("pend") ||
          statusWas.toLowerCase().includes("espera") ||
          statusWas.toLowerCase().includes("curso") ||
          statusWas.toLowerCase().includes("progreso") ||
          statusWas.toLowerCase().includes("nueva") ||
          statusWas.toLowerCase().includes("nuevo") ||
          statusWas.toLowerCase().includes("open") ||
          statusWas.toLowerCase().includes("todo");

        const syncError = await bestEffortSyncSubmission(
          supabase,
          admin,
          row.id,
          row.description,
          filesArr,
          row.submitted_by_email ?? normalizeEmail(row.assigned_to_email),
          row.submitted_at
        );

        return {
          ...row,
          status:
            syncError
              ? row.status
              : statusIsOpen
                ? "Entregada"
                : row.status,
          submission_path: primaryPath,
          submission_name: row.submission_name ?? primaryName,
          submission_mime: (row as unknown as { submission_mime?: string | null }).submission_mime ?? primaryMime,
          submission_files: (row as unknown as { submission_files?: unknown }).submission_files ?? filesJson,
          submitted_by_email:
            row.submitted_by_email ?? normalizeEmail(row.assigned_to_email) ?? null,
          description: upsertEntregaIntoDescription(
            row.description,
            primaryPath,
            (row.submitted_by_email ?? normalizeEmail(row.assigned_to_email)) || "supervisor",
            row.submitted_at ?? new Date().toISOString()
          ),
        };
      })
    );
  }

  let assignments = sortByMostRecentMonthFirst((data ?? []).filter((row) => {
    if (statusFilter === "all") return true;
    const status = (row.status ?? "").trim().toLowerCase();

    const isPending =
      status.includes("pend") ||
      status.includes("asign") ||
      status.includes("abiert") ||
      status === "" ||
      status === "new" ||
      status.includes("nueva");

    const isDelivered = status.includes("entreg");

    const isCompleted =
      !isDelivered &&
      (status.includes("comp") ||
        status.includes("done") ||
        status.includes("termin") ||
        status.includes("final") ||
        status.includes("cerrad"));

    if (statusFilter === "pending") return isPending && !isCompleted && !isDelivered;
    if (statusFilter === "delivered") return isDelivered;
    if (statusFilter === "completed") return isCompleted;
    return true;
  }));

  if (initialOpenId && !assignments.some((row) => row.id === initialOpenId)) {
    const singleResult = await fetchAssignmentById(preferredClient, initialOpenId);
    let singleRow = (singleResult.data as AssignmentRow | null) ?? null;

    if ((!singleRow || singleResult.error) && admin && preferredClient !== admin) {
      const fallbackSingle = await fetchAssignmentById(admin, initialOpenId);
      singleRow = (fallbackSingle.data as AssignmentRow | null) ?? null;
    }

    if (singleRow?.id) {
      assignments = sortByMostRecentMonthFirst([singleRow, ...assignments]);
    }
  }

  {
    const avatarUrlByEmail = await resolveAvatarUrlByEmail(
      admin,
      assignments.map((row) => row.assigned_to_email ?? "")
    );
    const reviewerProfiles = await resolveReviewerProfilesById(
      admin,
      assignments.map((row) => row.revisor_id ?? "")
    );
    assignments = attachReviewersToAssignments(
      attachAvatarsToAssignments(assignments, avatarUrlByEmail),
      reviewerProfiles
    );
  }

  async function deleteAssignment(formData: FormData) {
    "use server";

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || url.includes("__REPLACE_ME__") || anonKey.includes("__REPLACE_ME__")) {
      redirect("/?error=" + encodeURIComponent("Configura Supabase primero (env vars)."));
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/");

    const role = await (async () => {
      const strong = await strongCheckIsRevisor(supabase, user.id, {
        email: user.email ?? null,
      });
      return strong.decidedRole;
    })();
    if (role !== "revisor") {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("No tienes permisos para eliminar."));
    }

    const assignmentId = String(formData.get("assignment_id") ?? "").trim();
    if (!assignmentId) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("Falta assignment_id."));
    }

    const admin =
      serviceKey && !serviceKey.includes("__REPLACE_ME__")
        ? createSupabaseAdminClient(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;

    const verifyClient = admin ?? supabase;
    const verify = await verifyClient
      .from("asignaciones")
      .select("id, revisor_id, attachment_path")
      .eq("id", assignmentId)
      .maybeSingle();

    let row = verify.data as
      | { id: string; revisor_id?: string | null; attachment_path?: string | null }
      | null;
    let verifyError = verify.error;

    if ((!row || verifyError) && admin && verifyClient !== admin) {
      const fallback = await admin
        .from("asignaciones")
        .select("id, revisor_id, attachment_path")
        .eq("id", assignmentId)
        .maybeSingle();
      row = fallback.data as
        | { id: string; revisor_id?: string | null; attachment_path?: string | null }
        | null;
      verifyError = fallback.error;
    }

    if (verifyError || !row) {
      redirect(
        `${BASE_PATH}?error=` +
          encodeURIComponent(verifyError?.message ?? "La asignación no existe.")
      );
    }

    if (!row.revisor_id || row.revisor_id !== user.id) {
      redirect(
        `${BASE_PATH}?error=` +
          encodeURIComponent("Solo puedes eliminar las asignaciones que tú creaste.")
      );
    }

    if (row.attachment_path) {
      const storageClient = admin ?? supabase;
      await storageClient.storage
        .from("asignaciones")
        .remove([row.attachment_path])
        .catch(() => null);
    }

    const deleteClient = admin ?? supabase;
    const deleted = await deleteClient.from("asignaciones").delete().eq("id", assignmentId);

    if (deleted.error && admin && deleteClient !== admin) {
      const fallback = await admin.from("asignaciones").delete().eq("id", assignmentId);
      if (fallback.error) {
        redirect(`${BASE_PATH}?error=` + encodeURIComponent(fallback.error.message));
      }
    } else if (deleted.error) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent(deleted.error.message));
    }

    revalidatePath(BASE_PATH);
    redirect(`${BASE_PATH}?message=` + encodeURIComponent("Asignación eliminada."));
  }

  async function submitWork(formData: FormData) {
    "use server";
    void formData;
    redirect(`${BASE_PATH}?error=` + encodeURIComponent("Sólo los supervisores entregan tareas."));
  }

  async function saveComment(formData: FormData) {
    "use server";

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || url.includes("__REPLACE_ME__") || anonKey.includes("__REPLACE_ME__")) {
      redirect("/?error=" + encodeURIComponent("Configura Supabase primero (env vars)."));
    }

    const assignmentId = String(formData.get("assignment_id") ?? "").trim();
    const comment = String(formData.get("comment") ?? "").trim();
    if (!assignmentId) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("Falta assignment_id."));
    }
    if (!comment) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("Comentario vacío."));
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("Sesión inválida."));
    }

    const role = await (async () => {
      const strong = await strongCheckIsRevisor(supabase, user.id, {
        email: user.email ?? null,
      });
      return strong.decidedRole;
    })();
    if (role !== "revisor") {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("No tienes permisos para comentar."));
    }

    const admin =
      serviceKey && !serviceKey.includes("__REPLACE_ME__")
        ? createSupabaseAdminClient(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;

    const verifyA = await supabase
      .from("asignaciones")
      .select("id, title, assigned_to_email")
      .eq("id", assignmentId)
      .maybeSingle();

    let row = verifyA.data as {
      id?: string | null;
      title?: string | null;
      assigned_to_email?: string | null;
    } | null;
    let rowError = verifyA.error;

    if ((!row || rowError) && admin) {
      const verifyB = await admin
        .from("asignaciones")
        .select("id, title, assigned_to_email")
        .eq("id", assignmentId)
        .maybeSingle();
      row = verifyB.data as {
        id?: string | null;
        title?: string | null;
        assigned_to_email?: string | null;
      } | null;
      rowError = verifyB.error;
    }

    if (rowError) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent(rowError.message));
    }
    if (!row) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("La asignación no existe."));
    }

    const payload: Record<string, unknown> = {
      reviewer_comment: comment,
      reviewer_comment_at: new Date().toISOString(),
    };

    const updatedA = await supabase.from("asignaciones").update(payload).eq("id", assignmentId);
    let updateError = updatedA.error;

    if (updateError && admin) {
      const updatedB = await admin.from("asignaciones").update(payload).eq("id", assignmentId);
      updateError = updatedB.error;
    }

    if (updateError) {
      const msg = (updateError.message ?? "").toLowerCase();
      const code = (updateError as unknown as { code?: string } | null)?.code ?? "";
      const schemaMismatch =
        msg.includes("schema cache") ||
        msg.includes("could not find") ||
        msg.includes("does not exist") ||
        code === "PGRST204";

      if (schemaMismatch) {
        redirect(
          `${BASE_PATH}?error=` +
            encodeURIComponent(
              "Faltan columnas para guardar el comentario (reviewer_comment, reviewer_comment_at)."
            )
        );
      }

      redirect(`${BASE_PATH}?error=` + encodeURIComponent(updateError.message));
    }

    await createPlatformNotification(admin ?? supabase, {
      userEmail: row.assigned_to_email ?? null,
      type: "actividad_comentario",
      title: "Nueva retroalimentación del revisor",
      body: `${row.title ?? "Actividad"} — ${comment.slice(0, 160)}`,
      assignmentId,
      href: `/platform/task?status=all&assignment_id=${encodeURIComponent(assignmentId)}`,
    });

    revalidatePath("/platform/settings/notificaciones");
    redirect(`${BASE_PATH}?message=` + encodeURIComponent("Comentario enviado."));
  }

  async function markCompleted(formData: FormData) {
    "use server";

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anonKey || url.includes("__REPLACE_ME__") || anonKey.includes("__REPLACE_ME__")) {
      redirect("/?error=" + encodeURIComponent("Configura Supabase primero (env vars)."));
    }

    const assignmentId = String(formData.get("assignment_id") ?? "").trim();
    if (!assignmentId) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("Falta assignment_id."));
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("Sesión inválida."));
    }

    const role = await (async () => {
      const strong = await strongCheckIsRevisor(supabase, user.id, {
        email: user.email ?? null,
      });
      return strong.decidedRole;
    })();
    if (role !== "revisor") {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("No tienes permisos."));
    }

    const admin =
      serviceKey && !serviceKey.includes("__REPLACE_ME__")
        ? createSupabaseAdminClient(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;

    const verifyA = await supabase
      .from("asignaciones")
      .select("id, title, revisor_id, assigned_to_email")
      .eq("id", assignmentId)
      .maybeSingle();

    let row = verifyA.data as {
      title?: string | null;
      revisor_id?: string | null;
      assigned_to_email?: string | null;
    } | null;
    let rowError = verifyA.error;

    if ((!row || rowError) && admin) {
      const verifyB = await admin
        .from("asignaciones")
        .select("id, title, revisor_id, assigned_to_email")
        .eq("id", assignmentId)
        .maybeSingle();
      row = verifyB.data as {
        title?: string | null;
        revisor_id?: string | null;
        assigned_to_email?: string | null;
      } | null;
      rowError = verifyB.error;
    }

    if (rowError) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent(rowError.message));
    }
    if (!row) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent("La asignación no existe."));
    }

    const payloadWithCompleted: Record<string, unknown> = {
      status: "Completada",
      completed_at: new Date().toISOString(),
    };
    const payloadSimple: Record<string, unknown> = {
      status: "Completada",
    };

    const tryUpdate = async (payload: Record<string, unknown>) => {
      const first = await supabase.from("asignaciones").update(payload).eq("id", assignmentId);
      if (!first.error) return null;
      if (!admin) return first.error;
      const second = await admin.from("asignaciones").update(payload).eq("id", assignmentId);
      return second.error;
    };

    let updateError = await tryUpdate(payloadWithCompleted);
    if (updateError && isSchemaMismatch(updateError)) {
      updateError = await tryUpdate(payloadSimple);
    }

    if (updateError) {
      redirect(`${BASE_PATH}?error=` + encodeURIComponent(updateError.message));
    }

    await createPlatformNotification(admin ?? supabase, {
      userEmail: row.assigned_to_email ?? null,
      type: "actividad_calificada",
      title: "Actividad revisada y completada",
      body: `${row.title ?? "Actividad"} fue marcada como completada por el revisor.`,
      assignmentId,
      href: `/platform/task?status=completed&assignment_id=${encodeURIComponent(assignmentId)}`,
    });

    revalidatePath(BASE_PATH);
    revalidatePath("/platform/settings/notificaciones");
    redirect(`${BASE_PATH}?message=` + encodeURIComponent("Tarea marcada como completada."));
  }

  return (
    <TaskPageContent
      role={role}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
      sections={sections}
      statusFilter={statusFilter}
      error={error}
      assignments={assignments}
      initialOpenId={initialOpenId}
      basePath={BASE_PATH}
      onSubmit={submitWork}
      downloadBasePath={`${BASE_PATH}/download`}
      onSaveComment={saveComment}
      onDelete={deleteAssignment}
      onMarkCompleted={markCompleted}
      onUpdateAssignment={updateAssignment}
      onReturnToPending={returnAssignmentToPending}
    />
  );
}
