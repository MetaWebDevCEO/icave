import { redirect } from "next/navigation";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser, type UserRole } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../sections";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";
import { tipoLabel } from "@/app/platform/actividades-diarias/tipos";
import { formatCalendarDateShort } from "@/lib/calendar-date";

export const dynamic = "force-dynamic";

const ROW_SELECT =
  "*, puesto(nombre), turno(nombre), tipo(clave, descripcion), area(nombre), tipo_actividad(nombre), actividad(nombre)";

async function fetchActividades(
  supabase: SupabaseClient,
  admin: SupabaseClient | null,
  role: UserRole,
  userId: string
): Promise<ActividadDiariaRow[]> {
  const build = (client: SupabaseClient) => {
    const base = client.from("actividades_diarias").select(ROW_SELECT);
    const filtered = role === "revisor" ? base : base.eq("user_id", userId);
    return filtered
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false });
  };

  let res =
    role === "revisor" && admin
      ? await build(admin)
      : await build(supabase);
  if ((res.error || !res.data || (role === "revisor" && res.data.length === 0)) && admin) {
    res = await build(admin);
  }
  if (res.error) {
    console.error("[actividades-diarias/dashboard] No se pudieron cargar:", res.error.message);
  }
  return (res.data ?? []) as unknown as ActividadDiariaRow[];
}

function currentMonthKey(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function parseFecha(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default async function ActividadesDiariasDashboardPage() {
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
  const sections = buildActividadesSections(role);

  const admin =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const rows = await fetchActividades(supabase, admin, role, user.id);

  // Filtrar al mes actual
  const now = new Date();
  const mesActual = currentMonthKey(now);
  const rowsMes = rows.filter((r) => {
    const f = parseFecha(r.fecha);
    return f && currentMonthKey(f) === mesActual;
  });

  const totalMes = rowsMes.length;
  const ordinarias = rowsMes.filter((r) => !/extraordinaria/i.test(r.tipo_actividad?.nombre ?? "")).length;
  const extraordinarias = totalMes - ordinarias;
  const conPdf = rowsMes.filter((r) => !!r.file_path).length;

  // Conteo por tipo de actividad
  const porTipo = new Map<string, number>();
  for (const r of rowsMes) {
    const nombre = r.tipo_actividad?.nombre?.trim() || "Sin tipo";
    porTipo.set(nombre, (porTipo.get(nombre) ?? 0) + 1);
  }
  const porTipoArr = Array.from(porTipo.entries())
    .map(([nombre, count]) => ({ nombre, count }))
    .sort((a, b) => b.count - a.count);

  // Actividades recientes (últimas 8 del mes actual)
  const recientes = rowsMes.slice(0, 8);

  const nombreMes = now.toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <div className="mx-auto w-full max-w-6xl px-2 py-4 md:px-6 md:py-6">
        <div className="mb-6">
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[#141414]">
            Dashboard de Actividades
          </h1>
          <p className="mt-1 text-[15px] text-[#5f6775]">
            {role === "revisor"
              ? "Resumen de las actividades de todos los supervisores"
              : "Resumen de tus actividades"}{" "}
            · {nombreMes}
          </p>
        </div>

        {/* KPI cards */}
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiCard label="Total del mes" value={totalMes} color="#003373" />
          <KpiCard label="Ordinarias" value={ordinarias} color="#003373" />
          <KpiCard label="Extraordinarias" value={extraordinarias} color="#d97706" />
          <KpiCard label="Con PDF adjunto" value={conPdf} color="#7c3aed" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Distribución por tipo */}
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-950 dark:ring-zinc-800">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Por tipo de actividad
            </h2>
            {porTipoArr.length === 0 ? (
              <p className="text-sm text-zinc-500">Sin actividades registradas este mes.</p>
            ) : (
              <div className="space-y-2">
                {porTipoArr.map(({ nombre, count }) => {
                  const pct = totalMes > 0 ? Math.round((count / totalMes) * 100) : 0;
                  return (
                    <div key={nombre}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-zinc-600 dark:text-zinc-300">{nombre}</span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: "#009ADD" }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Actividades recientes */}
          <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-950 dark:ring-zinc-800 lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Actividades recientes
            </h2>
            {recientes.length === 0 ? (
              <p className="text-sm text-zinc-500">Aún no hay actividades registradas este mes.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-[11px] uppercase tracking-wider text-zinc-500 dark:border-zinc-800">
                      <th className="py-2 pr-3 font-medium">Fecha</th>
                      <th className="py-2 pr-3 font-medium">Tipo</th>
                      <th className="py-2 pr-3 font-medium">Actividad</th>
                      <th className="py-2 font-medium">PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recientes.map((r) => (
                      <tr
                        key={r.id}
                        className="border-b border-zinc-100 last:border-0 dark:border-zinc-800/50"
                      >
                        <td className="py-2 pr-3 text-zinc-700 dark:text-zinc-300">
                          {r.fecha ? formatCalendarDateShort(r.fecha) : "—"}
                        </td>
                        <td className="py-2 pr-3 text-zinc-700 dark:text-zinc-300">
                          {tipoLabel(r.tipo) ?? "—"}
                        </td>
                        <td className="py-2 pr-3 text-zinc-700 dark:text-zinc-300">
                          {r.actividad?.nombre ?? r.nombre_actividad ?? "—"}
                        </td>
                        <td className="py-2">
                          {r.file_path ? (
                            <span className="inline-flex items-center rounded-full bg-[#7c3aed]/10 px-2 py-0.5 text-[11px] font-medium text-[#7c3aed]">
                              Sí
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </PlatformShell>
  );
}

function KpiCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-950 dark:ring-zinc-800">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</span>
      </div>
      <div className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
        {value}
      </div>
    </div>
  );
}
