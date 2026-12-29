import { redirect } from "next/navigation";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../sections";
import { groupReportes } from "../catalogo-reporte";
import type { ActividadDiariaRow } from "../tipos";
import { SupervisorCard } from "./supervisor-card";

export const dynamic = "force-dynamic";

const AVATAR_BUCKET = "avatars";
const AVATAR_EXPIRES_SECONDS = 60 * 60;
const SUPERVISOR_ROLE_CODES = new Set([
  "2",
  "supervisor",
  "usuario",
  "admin",
  "administrador",
  "sup",
  "s",
]);

type AuthUser = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
};

type SupervisorCardData = {
  id: string;
  name: string;
  email: string | null;
  turno: string | null;
  avatarUrl: string | null;
  stats: {
    reportesMes: number;
    actividadesMes: number;
    extraordinarias: number;
    evidenciaPct: number;
    spark: number[];
  };
};

const EXTRAORDINARIA_ID = 3;

function mexicoMonthKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

function mexicoDayOfMonth() {
  return Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      day: "2-digit",
    }).format(new Date()),
  );
}

function emptySpark() {
  return Array.from({ length: Math.max(mexicoDayOfMonth(), 1) }, () => 0);
}

function emptyStats(): SupervisorCardData["stats"] {
  return {
    reportesMes: 0,
    actividadesMes: 0,
    extraordinarias: 0,
    evidenciaPct: 0,
    spark: emptySpark(),
  };
}

function statsForMonth(
  rows: Array<{
    user_id?: unknown;
    fecha?: unknown;
    id_turno?: unknown;
    id_puesto?: unknown;
    id_tipo?: unknown;
    id_tipo_actividad?: unknown;
    file_path?: unknown;
    turno?: unknown;
  }>,
  userId: string,
  monthKey: string,
): SupervisorCardData["stats"] {
  const monthRows = rows.filter((row) => {
    const id = typeof row.user_id === "string" ? row.user_id.trim() : "";
    const fecha = typeof row.fecha === "string" ? row.fecha : "";
    return id === userId && fecha.startsWith(monthKey);
  });

  if (monthRows.length === 0) return emptyStats();

  const reportesMes = groupReportes(
    monthRows.map((row) => ({
      id: "",
      user_id: userId,
      user_email: null,
      fecha: typeof row.fecha === "string" ? row.fecha : null,
      id_puesto: typeof row.id_puesto === "number" ? row.id_puesto : null,
      id_turno: typeof row.id_turno === "number" ? row.id_turno : null,
      id_tipo: typeof row.id_tipo === "number" ? row.id_tipo : null,
      id_area: null,
      id_tipo_actividad: typeof row.id_tipo_actividad === "number" ? row.id_tipo_actividad : null,
      id_actividad: null,
      puesto: null,
      turno:
        row.turno && typeof row.turno === "object" && "nombre" in row.turno
          ? (row.turno as { nombre: string })
          : null,
      tipo: null,
      area: null,
      tipo_actividad: null,
      actividad: null,
      file_path: typeof row.file_path === "string" ? row.file_path : null,
      file_bucket: null,
      file_name: null,
      file_mime: null,
      created_at: null,
      updated_at: null,
    })) as ActividadDiariaRow[],
  ).length;

  const extraordinarias = monthRows.filter((row) => row.id_tipo_actividad === EXTRAORDINARIA_ID).length;
  const conEvidencia = monthRows.filter(
    (row) => typeof row.file_path === "string" && row.file_path.trim(),
  ).length;
  const spark = emptySpark();
  for (const row of monthRows) {
    const fecha = typeof row.fecha === "string" ? row.fecha : "";
    const day = Number(fecha.slice(8, 10));
    if (day >= 1 && day <= spark.length) spark[day - 1] += 1;
  }

  return {
    reportesMes,
    actividadesMes: monthRows.length,
    extraordinarias,
    evidenciaPct: Math.round((conEvidencia / monthRows.length) * 100),
    spark,
  };
}

function normalizeRoleCode(value: unknown) {
  return typeof value === "string" || typeof value === "number"
    ? String(value).trim().toLowerCase()
    : "";
}

function metadataIsSupervisor(metadata: Record<string, unknown> | null | undefined) {
  if (!metadata) return false;
  const values = [metadata.role, metadata.rol, metadata.role_id, metadata.rol_id];
  return values.some((value) => {
    const normalized = normalizeRoleCode(value);
    return normalized === "supervisor" || normalized === "2" || normalized === "6";
  });
}

function metadataText(metadata: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function displayName(user: AuthUser, email: string | null) {
  const metadata = { ...user.app_metadata, ...user.user_metadata };
  const name = metadataText(metadata, ["full_name", "display_name", "name"]);
  if (name) return name;
  if (!email) return "Supervisor";

  return (email.split("@")[0] ?? "Supervisor")
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function fetchSupervisores(
  client: SupabaseClient,
  admin: SupabaseClient | null,
): Promise<SupervisorCardData[]> {
  const [rolesResult, userRolesResult, profilesResult, activitiesResult] = await Promise.all([
    client.from("roles").select("id, code, name").limit(100),
    client.from("user_roles").select("user_id, role_code").limit(5000),
    client.from("profiles").select("id, user_id, role_code, rol, role, email").limit(5000),
    client
      .from("actividades_diarias")
      .select("user_id, fecha, created_at, id_turno, id_puesto, id_tipo, id_tipo_actividad, file_path, turno(nombre)")
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5000),
  ]);

  const roleCodes = new Set(SUPERVISOR_ROLE_CODES);
  for (const role of rolesResult.data ?? []) {
    const name = typeof role.name === "string" ? role.name.trim().toLowerCase() : "";
    const id = Number(role.id);
    if (name === "supervisor" || id === 6) {
      const code = normalizeRoleCode(role.code);
      if (code) roleCodes.add(code);
    }
  }

  const supervisorIds = new Set<string>();
  const emailById = new Map<string, string>();

  for (const row of userRolesResult.data ?? []) {
    const id = typeof row.user_id === "string" ? row.user_id.trim() : "";
    if (id && roleCodes.has(normalizeRoleCode(row.role_code))) supervisorIds.add(id);
  }

  for (const row of profilesResult.data ?? []) {
    const id =
      typeof row.user_id === "string"
        ? row.user_id.trim()
        : typeof row.id === "string"
          ? row.id.trim()
          : "";
    if (!id) continue;

    const matchesSupervisor = [row.role_code, row.rol, row.role].some((value) =>
      roleCodes.has(normalizeRoleCode(value)),
    );
    if (matchesSupervisor) supervisorIds.add(id);

    const email = typeof row.email === "string" ? row.email.trim() : "";
    if (email) emailById.set(id, email);
  }

  const authUsers: AuthUser[] = [];
  if (admin) {
    try {
      const perPage = 1000;
      for (let page = 1; ; page += 1) {
        const result = await admin.auth.admin.listUsers({ page, perPage });
        if (result.error) {
          console.error(
            "[actividades-diarias/supervisores] No se pudieron listar usuarios:",
            result.error.message,
          );
          break;
        }

        const users = (result.data.users ?? []) as AuthUser[];
        authUsers.push(...users);
        if (users.length < perPage) break;
      }
    } catch (error) {
      console.error("[actividades-diarias/supervisores] Error al listar usuarios:", error);
    }
  }

  for (const user of authUsers) {
    if (metadataIsSupervisor(user.user_metadata)) supervisorIds.add(user.id);
  }

  const latestTurnoByUser = new Map<string, string>();
  for (const row of activitiesResult.data ?? []) {
    const id = typeof row.user_id === "string" ? row.user_id.trim() : "";
    const turno =
      row.turno &&
      typeof row.turno === "object" &&
      "nombre" in row.turno &&
      typeof row.turno.nombre === "string"
        ? row.turno.nombre.trim()
        : "";
    if (id && turno && !latestTurnoByUser.has(id)) latestTurnoByUser.set(id, turno);
  }

  const monthKey = mexicoMonthKey();
  const activityRows = activitiesResult.data ?? [];
  const authById = new Map(authUsers.map((user) => [user.id, user]));
  const supervisorData = Array.from(supervisorIds).map((id) => {
    const user = authById.get(id);
    const email = user?.email?.trim() || emailById.get(id) || null;
    const metadata = { ...user?.app_metadata, ...user?.user_metadata };
    const avatarPath = metadataText(metadata, ["avatar_path"]);
    const avatarBucket = metadataText(metadata, ["avatar_bucket"]) || AVATAR_BUCKET;
    const fallbackAvatar = metadataText(metadata, ["avatar_url", "picture", "photo_url"]);

    return {
      id,
      name: user ? displayName(user, email) : displayName({ id }, email),
      email,
      turno: latestTurnoByUser.get(id) ?? metadataText(metadata, ["turno", "shift"]),
      stats: statsForMonth(activityRows, id, monthKey),
      avatarBucket,
      avatarPath,
      fallbackAvatar,
    };
  });

  const cards = await Promise.all(
    supervisorData.map(async (supervisor): Promise<SupervisorCardData> => {
      let avatarUrl = supervisor.fallbackAvatar;
      if (supervisor.avatarPath) {
        try {
          const result = await (admin ?? client).storage
            .from(supervisor.avatarBucket)
            .createSignedUrl(supervisor.avatarPath, AVATAR_EXPIRES_SECONDS);
          if (!result.error && result.data?.signedUrl) avatarUrl = result.data.signedUrl;
        } catch {
          // Mantiene la URL de proveedor si el avatar privado no se puede firmar.
        }
      }

      return {
        id: supervisor.id,
        name: supervisor.name,
        email: supervisor.email,
        turno: supervisor.turno,
        avatarUrl,
        stats: supervisor.stats,
      };
    }),
  );

  return cards.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export default async function ActividadesSupervisoresPage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || url.includes("__REPLACE_ME__") || anonKey.includes("__REPLACE_ME__")) {
    redirect("/?error=" + encodeURIComponent("Configura Supabase primero (env vars)."));
  }

  const supabase = (await createClient()) as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const role = await resolveRoleForUser(supabase, user.id, { email: user.email ?? null });

  // Listado exclusivo de revisores; los supervisores ven su propio dashboard.
  if (role !== "revisor") {
    redirect("/platform/actividades-diarias");
  }

  const admin =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const supervisores = await fetchSupervisores(admin ?? supabase, admin);
  const sections = buildActividadesSections(role);

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <div className="mx-auto w-full max-w-6xl px-2 py-4 md:px-6 md:py-6">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[#141414]">
              Act. Supervisores
            </h1>
            <p className="mt-1 text-[15px] text-[#5f6775]">
              Supervisores registrados y su avance del mes.
            </p>
          </div>
          <span className="text-sm text-[#697386]">
            {supervisores.length} supervisor{supervisores.length === 1 ? "" : "es"}
          </span>
        </div>

        {supervisores.length > 0 ? (
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {supervisores.map((supervisor) => (
              <SupervisorCard key={supervisor.id} supervisor={supervisor} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#d9dee7] bg-white px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-[#172033]">
              No hay supervisores registrados
            </h2>
            <p className="mt-1 text-sm text-[#697386]">
              Cuando se asignen usuarios al rol de Supervisor, aparecerán aquí.
            </p>
          </div>
        )}
      </div>
    </PlatformShell>
  );
}
