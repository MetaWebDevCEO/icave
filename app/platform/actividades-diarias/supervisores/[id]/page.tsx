import Link from "next/link";
import { redirect } from "next/navigation";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../../sections";
import { fetchAllActivityRecords } from "../../activity-records";
import { groupReportes } from "../../catalogo-reporte";
import { SupervisorTurnoCalendar } from "./turno-calendar";
import { Avatar } from "@/components/ui/avatar";
import { ChevronLeft } from "@/components/ui/icons";

export const dynamic = "force-dynamic";

const AVATAR_BUCKET = "avatars";
const AVATAR_EXPIRES_SECONDS = 60 * 60;

type SupervisorDetail = {
  id: string;
  name: string;
  email: string | null;
  turno: string | null;
  avatarUrl: string | null;
};

function metadataText(metadata: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function displayName(
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null },
  email: string | null,
) {
  const metadata = user.user_metadata ?? {};
  const name = metadataText(metadata, ["full_name", "display_name", "name"]);
  if (name) return name;
  if (!email) return "Supervisor";

  return (email.split("@")[0] ?? "Supervisor")
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function fetchSupervisorById(
  client: SupabaseClient,
  admin: SupabaseClient | null,
  supervisorId: string,
): Promise<SupervisorDetail | null> {
  const [profilesResult, activitiesResult] = await Promise.all([
    client
      .from("profiles")
      .select("id, user_id, role_code, rol, role, email, turno, shift")
      .limit(5000),
    client
      .from("actividades_diarias")
      .select("user_id, fecha, created_at, turno(nombre)")
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5000),
  ]);

  let email: string | null = null;
  let turno: string | null = null;

  for (const row of profilesResult.data ?? []) {
    const id =
      typeof row.user_id === "string"
        ? row.user_id.trim()
        : typeof row.id === "string"
          ? row.id.trim()
          : "";
    if (id !== supervisorId) continue;
    email = typeof row.email === "string" ? row.email.trim() : email;
    turno =
      metadataText(row as Record<string, unknown>, ["turno", "shift"]) ?? turno;
  }

  if (!turno) {
    for (const row of activitiesResult.data ?? []) {
      const id = typeof row.user_id === "string" ? row.user_id.trim() : "";
      if (id !== supervisorId) continue;
      const t =
        row.turno &&
        typeof row.turno === "object" &&
        "nombre" in row.turno &&
        typeof row.turno.nombre === "string"
          ? row.turno.nombre.trim()
          : "";
      if (t) {
        turno = t;
        break;
      }
    }
  }

  let user:
    | { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null }
    | null = null;
  if (admin) {
    try {
      const result = await admin.auth.admin.getUserById(supervisorId);
      if (!result.error && result.data.user) {
        user = result.data.user as {
          id: string;
          email?: string | null;
          user_metadata?: Record<string, unknown> | null;
        };
        email = email ?? user.email?.trim() ?? null;
      }
    } catch {
      /* ignore */
    }
  }

  if (!user && !email) return null;

  const fallback = user ?? { id: supervisorId, email };
  const metadata = user?.user_metadata ?? {};
  const avatarPath = metadataText(metadata, ["avatar_path"]);
  const avatarBucket = metadataText(metadata, ["avatar_bucket"]) || AVATAR_BUCKET;
  const fallbackAvatar = metadataText(metadata, ["avatar_url", "picture", "photo_url"]);

  let avatarUrl = fallbackAvatar;
  if (avatarPath) {
    try {
      const result = await (admin ?? client).storage
        .from(avatarBucket)
        .createSignedUrl(avatarPath, AVATAR_EXPIRES_SECONDS);
      if (!result.error && result.data?.signedUrl) avatarUrl = result.data.signedUrl;
    } catch {
      /* mantiene fallback */
    }
  }

  return {
    id: supervisorId,
    name: displayName(fallback, email),
    email,
    turno,
    avatarUrl,
  };
}

export default async function SupervisorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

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
  if (role !== "revisor") {
    redirect("/platform/actividades-diarias");
  }

  const admin =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const supervisor = await fetchSupervisorById(admin ?? supabase, admin, id);
  if (!supervisor) {
    redirect("/platform/actividades-diarias/supervisores");
  }

  const actividades = await fetchAllActivityRecords({
    supabase: admin ?? supabase,
    admin,
    userId: id,
  });
  const sections = buildActividadesSections(role);

  // Estadísticas del supervisor (calculadas en memoria sobre sus actividades)
  const EXTRAORDINARIA_ID = 3;
  const total = actividades.length;
  const extraordinarias = actividades.filter(
    (a) => a.id_tipo_actividad === EXTRAORDINARIA_ID,
  ).length;

  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [yearStr, monthStr] = todayKey.split("-");
  const initialYear = Number(yearStr);
  const initialMonth = Number(monthStr) - 1;
  const mesActual = `${yearStr}-${monthStr}`;

  const esteMes = actividades.filter((a) => {
    const f = a.fecha;
    return typeof f === "string" && f.startsWith(mesActual);
  }).length;

  const reportesMes = groupReportes(
    actividades.filter((a) => typeof a.fecha === "string" && a.fecha.startsWith(mesActual)),
  ).length;

  const pctExtraordinarias = total > 0 ? Math.round((extraordinarias / total) * 100) : 0;

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <div className="mx-auto w-full max-w-6xl px-2 py-4 md:px-6 md:py-6">
        <Link
          href="/platform/actividades-diarias/supervisores"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#003373] transition hover:text-[#0A4A9E] hover:underline"
        >
          <ChevronLeft size={16} />
          Volver a supervisores
        </Link>

        {/* Header del supervisor */}
        <section className="mt-4 overflow-hidden rounded-2xl border border-[#e7e9ed] bg-white shadow-[0_2px_8px_rgba(18,32,56,0.04)]">
          <div className="flex flex-wrap items-center gap-5 px-6 py-6">
            <Avatar
              src={supervisor.avatarUrl}
              alt={supervisor.name}
              initials={supervisor.name}
              className="h-16 w-16 border-2 border-[#dce7f7] bg-[#eaf0fb] text-lg text-[#003373]"
            />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[24px] font-semibold tracking-[-0.02em] text-[#172033]">
                {supervisor.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <span className="inline-flex items-center rounded-full bg-[#eaf0fb] px-2.5 py-1 text-xs font-medium text-[#003373]">
                  Supervisor
                </span>
                {supervisor.turno && (
                  <span className="text-[#5f6775]">
                    Turno: <span className="font-medium text-[#343b49]">{supervisor.turno}</span>
                  </span>
                )}
                {supervisor.email && (
                  <span className="text-[#5f6775]">
                    <span className="font-medium text-[#343b49]">{supervisor.email}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-xl bg-[#EAF0FB] px-4 py-3 text-center">
              <div className="text-2xl font-semibold text-[#003373]">{total}</div>
              <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#5f6775]">
                {total === 1 ? "actividad" : "actividades"}
              </div>
            </div>
          </div>
        </section>

        {/* Estadísticas */}
        <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Reportes del mes"
            value={reportesMes}
            sub="Turnos reportados en el mes"
            tone="navy"
          />
          <StatCard label="Extraordinarias" value={extraordinarias} sub="Fuera de lo habitual" tone="blue" />
          <StatCard label="Actividades del mes" value={esteMes} sub="Registradas en el mes" tone="steel" />
          <StatCard
            label="% Extraordinarias"
            value={`${pctExtraordinarias}%`}
            sub={`${extraordinarias} de ${total} actividades`}
            tone="light"
          />
        </section>

        {/* Calendario mensual por turnos */}
        <div className="mt-6">
          <SupervisorTurnoCalendar
            rows={actividades}
            initialYear={initialYear}
            initialMonth={initialMonth}
            todayKey={todayKey}
            showPersona
            personas={{
              [supervisor.id]: {
                id: supervisor.id,
                name: supervisor.name,
                email: supervisor.email,
                avatarUrl: supervisor.avatarUrl,
              },
            }}
          />
        </div>      </div>
    </PlatformShell>
  );
}

const TONES: Record<
  string,
  { bg: string; label: string; value: string; sub: string; bar: string }
> = {
  navy: {
    bg: "bg-[#081a33]",
    label: "text-[#9FC2FF]",
    value: "text-white",
    sub: "text-white/50",
    bar: "bg-[#1a4f9c]",
  },
  blue: {
    bg: "bg-[#003373]",
    label: "text-[#9FC2FF]",
    value: "text-white",
    sub: "text-white/55",
    bar: "bg-[#0A4A9E]",
  },
  steel: {
    bg: "bg-[#1a3a5c]",
    label: "text-[#9FC2FF]",
    value: "text-white",
    sub: "text-white/55",
    bar: "bg-[#2a5080]",
  },
  light: {
    bg: "bg-white border border-[#e6e8ec]",
    label: "text-[#5f6775]",
    value: "text-[#081a33]",
    sub: "text-[#8b93a1]",
    bar: "bg-[#EAF0FB]",
  },
};

function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string | number;
  sub: string;
  tone: keyof typeof TONES;
}) {
  const t = TONES[tone];
  return (
    <div
      className={`relative flex flex-col justify-between rounded-xl px-4 py-3 shadow-[0_1px_2px_rgba(20,20,20,0.04)] ${t.bg}`}
    >
      <div className="flex items-center justify-between">
        <span className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${t.label}`}>
          {label}
        </span>
        <span className={`h-1.5 w-1.5 rounded-full ${t.bar}`} />
      </div>
      <div className="mt-2">
        <div className={`text-[26px] font-semibold leading-none tracking-[-0.02em] ${t.value}`}>
          {value}
        </div>
        <div className={`mt-1.5 text-[11px] ${t.sub}`}>{sub}</div>
      </div>
    </div>
  );
}
