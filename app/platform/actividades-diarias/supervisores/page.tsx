import { redirect } from "next/navigation";
import Link from "next/link";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../sections";
import { Avatar } from "@/components/ui/avatar";
import { ChevronRight } from "@/components/ui/icons";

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
};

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
      .select("user_id, fecha, created_at, turno(nombre)")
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
              Supervisores registrados en la plataforma.
            </p>
          </div>
          <span className="text-sm text-[#697386]">
            {supervisores.length} supervisor{supervisores.length === 1 ? "" : "es"}
          </span>
        </div>

        {supervisores.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {supervisores.map((supervisor) => (
              <article
                key={supervisor.id}
                className="rounded-2xl border border-[#e7e9ed] bg-white p-5 shadow-[0_2px_8px_rgba(18,32,56,0.04)] transition-shadow hover:shadow-[0_8px_24px_rgba(18,32,56,0.08)]"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold tracking-[-0.02em] text-[#172033]">
                      {supervisor.name}
                    </h2>
                    <span className="mt-2 inline-flex items-center rounded-full bg-[#eaf0fb] px-2.5 py-1 text-xs font-medium text-[#003373]">
                      Supervisor
                    </span>
                  </div>
                  <Avatar
                    src={supervisor.avatarUrl}
                    alt={supervisor.name}
                    initials={supervisor.name}
                    className="h-11 w-11 border-2 border-[#dce7f7] bg-[#eaf0fb] text-sm text-[#003373]"
                  />
                </div>

                <dl className="mt-5 space-y-3 border-t border-[#f0f1f3] pt-4 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-[#858b98]">Turno</dt>
                    <dd className="text-right font-medium text-[#343b49]">
                      {supervisor.turno || "Sin turno registrado"}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-[#858b98]">Correo</dt>
                    <dd className="break-all text-right font-medium text-[#343b49]">
                      {supervisor.email || "Sin correo registrado"}
                    </dd>
                  </div>
                </dl>

                <Link
                  href={`/platform/actividades-diarias/supervisores/${supervisor.id}`}
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#003373] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,51,115,0.16)] transition hover:bg-[#0A4A9E] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#003373]/20"
                >
                  Ver actividades
                  <ChevronRight size={16} />
                </Link>
              </article>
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
