import Image from "next/image";
import { createClient } from "@/utils/supabase/server";
import { createServiceClient } from "@/utils/supabase/service";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ModulosGrid } from "@/app/platform/components/modulos-grid";
import { resolveRoleForUser, type UserRole } from "@/lib/platform-roles";

type AssignmentRow = {
  id: string;
  status: string | null;
  created_at: string | null;
  submitted_at: string | null;
  assigned_to_email: string | null;
};

type MuroStats = {
  // Supervisores
  asignadas: number;
  pendientes: number;
  entregadasHoy: number;
  // Revisores
  entregadasTotal: number;
  actividadesDiarias: number;
  rendimientoSupervisores: number;
  // Compartido (avance)
  porcentajeEntregadas: number;
};

const isCompletedStatus = (s: string) => /comp|done|termin|final|cerrad/.test(s);
const isDeliveredStatus = (s: string) => /entreg/.test(s);

const parseDate = (v: string | null): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const ymKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

const ymdKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate(),
  ).padStart(2, "0")}`;

async function fetchMuroStats(
  client: SupabaseClient,
  email: string,
  role: UserRole,
): Promise<MuroStats> {
  const stats: MuroStats = {
    asignadas: 0,
    pendientes: 0,
    entregadasHoy: 0,
    entregadasTotal: 0,
    actividadesDiarias: 0,
    rendimientoSupervisores: 0,
    porcentajeEntregadas: 0,
  };

  const today = new Date();
  const currentYm = ymKey(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)));
  const todayYmd = ymdKey(
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())),
  );

  // 1) Asignaciones de Promas (gestión de actividades)
  try {
    let query = client
      .from("asignaciones")
      .select("id, status, created_at, submitted_at, assigned_to_email")
      .limit(5000);

    if (role === "usuario") {
      query = query.ilike("assigned_to_email", email);
    }

    const { data, error } = await query;
    if (!error && data) {
      const rows = (data as AssignmentRow[]).filter((r) => {
        const created = parseDate(r.created_at);
        return created && ymKey(created) === currentYm;
      });

      if (role === "usuario") {
        stats.asignadas = rows.length;
        stats.entregadasTotal = rows.filter((r) => {
          const s = (r.status ?? "").toLowerCase();
          return isDeliveredStatus(s) || isCompletedStatus(s);
        }).length;
        stats.pendientes = Math.max(0, stats.asignadas - stats.entregadasTotal);
        stats.entregadasHoy = rows.filter((r) => {
          const submitted = parseDate(r.submitted_at);
          return submitted && ymdKey(submitted) === todayYmd;
        }).length;
        if (stats.asignadas > 0) {
          stats.porcentajeEntregadas = Math.round((stats.entregadasTotal / stats.asignadas) * 100);
        }
      } else {
        // Revisor: total entregadas, total asignadas y rendimiento promedio por supervisor.
        stats.asignadas = rows.length;
        stats.entregadasTotal = rows.filter((r) => {
          const s = (r.status ?? "").toLowerCase();
          return isDeliveredStatus(s) || isCompletedStatus(s);
        }).length;

        // Rendimiento de supervisores: promedio de (entregadas / asignadas)
        // por cada supervisor que tenga asignaciones en el mes.
        const bySupervisor = new Map<string, { total: number; done: number }>();
        for (const r of rows) {
          const key = (r.assigned_to_email ?? "sin-asignar").trim().toLowerCase();
          const entry = bySupervisor.get(key) ?? { total: 0, done: 0 };
          entry.total += 1;
          const s = (r.status ?? "").toLowerCase();
          if (isDeliveredStatus(s) || isCompletedStatus(s)) entry.done += 1;
          bySupervisor.set(key, entry);
        }
        let sum = 0;
        let count = 0;
        for (const v of bySupervisor.values()) {
          if (v.total > 0) {
            sum += v.done / v.total;
            count += 1;
          }
        }
        stats.rendimientoSupervisores = count > 0 ? Math.round((sum / count) * 100) : 0;
      }
    }
  } catch {
    /* ignore */
  }

  // 2) Reportes diarios realizados por todos en lo que va del mes (agrupados por turno)
  if (role === "revisor") {
    try {
      const { data: dailyRows } = await client
        .from("actividades_diarias")
        .select("user_id, user_email, fecha, created_at, id_turno, id_puesto, id_tipo")
        .limit(10000);

      if (dailyRows) {
        const reportKeys = new Set<string>();
        for (const r of dailyRows as Array<{
          user_id?: string | null;
          user_email?: string | null;
          fecha?: string | null;
          created_at?: string | null;
          id_turno?: number | null;
          id_puesto?: number | null;
          id_tipo?: number | null;
        }>) {
          const fechaMatch = /^(\d{4}-\d{2}-\d{2})/.exec((r.fecha ?? "").trim());
          let dateKey = fechaMatch?.[1] ?? "";
          let rowYm = dateKey ? dateKey.slice(0, 7) : "";
          if (!rowYm) {
            const created = parseDate(r.created_at ?? null);
            if (!created) continue;
            rowYm = ymKey(created);
            dateKey = ymdKey(created);
          }
          if (rowYm !== currentYm) continue;

          const owner = (r.user_id ?? r.user_email ?? "").trim().toLowerCase();
          const key = [
            owner,
            dateKey,
            r.id_turno ?? "",
            r.id_puesto ?? "",
            r.id_tipo ?? "",
          ].join("|");
          reportKeys.add(key);
        }
        stats.actividadesDiarias = reportKeys.size;
      }
    } catch {
      /* ignore */
    }
  }

  return stats;
}

export default async function PlatformPage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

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

  let role: UserRole = "usuario";
  try {
    role = await resolveRoleForUser(supabase, user.id, { email: user.email ?? null });
  } catch {
    role = "usuario";
  }

  const email = (user.email ?? user.id).trim();
  const nameFromEmail = email.split("@")[0] ?? email;
  const fallbackName = nameFromEmail
    .split(/[._-]+/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");

  const initials =
    (nameFromEmail
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U");

  const metadata =
    user.user_metadata && typeof user.user_metadata === "object"
      ? (user.user_metadata as Record<string, unknown>)
      : null;
  const bucket =
    metadata && typeof metadata.avatar_bucket === "string" && metadata.avatar_bucket.trim()
      ? metadata.avatar_bucket.trim()
      : "avatars";
  const avatarPath =
    metadata && typeof metadata.avatar_path === "string" ? metadata.avatar_path.trim() : "";

  let avatarUrl: string | null = null;
  if (avatarPath) {
    try {
      const { data } = await supabase.storage.from(bucket).createSignedUrl(avatarPath, 60 * 10);
      avatarUrl = data?.signedUrl ?? null;
    } catch {
      avatarUrl = null;
    }
  }

  // Intentar obtener el nombre real desde profiles.
  let profileName = fallbackName;
  let service: SupabaseClient | null = null;
  try {
    service = createServiceClient() as unknown as SupabaseClient;
    const { data: profile } = await service
      .from("profiles")
      .select("full_name, name, email")
      .ilike("email", email)
      .maybeSingle();
    const p = profile as { full_name?: string | null; name?: string | null } | null;
    const candidate = (p?.full_name ?? p?.name ?? "").trim();
    if (candidate) profileName = candidate;
  } catch {
    /* profiles opcional / service role ausente */
    service = null;
  }

  // Usamos el service client para que el revisor pueda ver todas las asignaciones
  // (RLS podría limitar el client normal). Para supervisor, filtramos por email.
  const statsClient = (role === "revisor" && service ? service : supabase) as unknown as SupabaseClient;
  const stats = await fetchMuroStats(statsClient, email, role);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Buenos días";
    if (h < 19) return "Buenas tardes";
    return "Buenas noches";
  })();

  const roleLabel = role === "revisor" ? "Revisor" : "Supervisor";

  return (
    <div className="h-screen overflow-hidden bg-[#f4f5f7] font-sans text-[#141414]">
      <main className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 px-6 py-5">
        {/* HERO */}
        <section className="relative flex-shrink-0 overflow-hidden rounded-2xl bg-[#081a33] px-6 py-4 sm:px-8 sm:py-5">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -right-20 -top-24 h-[280px] w-[280px] rounded-full bg-[radial-gradient(circle_at_30%_30%,#1a4f9c_0%,#0d2f63_45%,transparent_70%)] opacity-70 blur-[2px]" />
            <div className="absolute -bottom-24 -left-10 h-[240px] w-[240px] rounded-full bg-[radial-gradient(circle_at_60%_40%,#0A4A9E_0%,#062a57_50%,transparent_75%)] opacity-60" />
            <div className="absolute right-1/4 top-1/3 h-[180px] w-[180px] rounded-full bg-[radial-gradient(circle,#1e5fb4_0%,transparent_65%)] opacity-30 blur-xl" />
          </div>

          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 backdrop-blur-sm">
                <Image
                  src="/iso%20(2).svg"
                  alt="ICAVE"
                  width={24}
                  height={24}
                  className="h-6 w-6 object-contain"
                />
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9FC2FF]">
                  Promas ICAVE
                </div>
                <h1 className="truncate text-[22px] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[26px]">
                  {greeting},{" "}
                  <span className="text-[#9FC2FF]">{profileName}</span>
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 backdrop-blur-sm">
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-[#003373] text-[11px] font-semibold text-white ring-2 ring-[#9FC2FF]/40">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={`Avatar de ${email}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
              <span className="max-w-[8rem] truncate text-xs font-medium text-white/80">
                {email}
              </span>
            </div>
          </div>
        </section>

        {/* MÉTRICAS */}
        {role === "revisor" ? (
          <section className="flex-shrink-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Actividades entregadas"
              value={`${stats.entregadasTotal.toLocaleString("es-MX")} de ${stats.asignadas.toLocaleString("es-MX")}`}
              sub="Actividades programadas"
              tone="navy"
            />
            <StatCard
              label="Reportes diarios"
              value={stats.actividadesDiarias.toLocaleString("es-MX")}
              sub="Realizados este mes"
              tone="blue"
            />
            <div className="relative flex items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-[0_1px_2px_rgba(20,20,20,0.04)] ring-1 ring-[#e6e8ec]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#003373] text-sm font-semibold text-white ring-2 ring-[#EAF0FB]">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={`Avatar de ${profileName}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5f6775]">
                  {roleLabel}
                </div>
                <div className="truncate text-[15px] font-semibold leading-tight text-[#081a33]">
                  {profileName}
                </div>
                <div className="truncate text-[11px] text-[#8b93a1]">{email}</div>
              </div>
            </div>
            <StatCard
              label="Rendimiento supervisores"
              value={`${stats.rendimientoSupervisores}%`}
              sub="Promedio de entrega"
              tone="light"
            />
          </section>
        ) : (
          <section className="flex-shrink-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Actividades asignadas"
              value={stats.asignadas.toLocaleString("es-MX")}
              sub="Actividades programadas"
              tone="navy"
            />
            <StatCard
              label="Actividades pendientes"
              value={stats.pendientes.toLocaleString("es-MX")}
              sub="Por entregar en el mes"
              tone="blue"
            />
            <div className="relative flex items-center gap-3 rounded-xl bg-white px-4 py-3 shadow-[0_1px_2px_rgba(20,20,20,0.04)] ring-1 ring-[#e6e8ec]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#003373] text-sm font-semibold text-white ring-2 ring-[#EAF0FB]">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={`Avatar de ${profileName}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5f6775]">
                  {roleLabel}
                </div>
                <div className="truncate text-[15px] font-semibold leading-tight text-[#081a33]">
                  {profileName}
                </div>
                <div className="truncate text-[11px] text-[#8b93a1]">{email}</div>
              </div>
            </div>
            <StatCard
              label="Avance Promas"
              value={`${stats.porcentajeEntregadas}%`}
              sub={`${stats.entregadasTotal} de ${stats.asignadas} entregadas`}
              tone="light"
            />
          </section>
        )}

        {/* MÓDULOS */}
        <div className="min-h-0 flex-1">
          <ModulosGrid role={role} />
        </div>
      </main>
    </div>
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
  value: string;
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
