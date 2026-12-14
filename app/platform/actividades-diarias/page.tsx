import { redirect } from "next/navigation";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "./sections";
import type { ActividadesCatalogos } from "@/app/platform/actividades-diarias/tipos";
import { SupervisorView } from "@/app/platform/actividades-diarias/supervisor/supervisor-view";
import { ActivityEntryPanel } from "@/app/platform/actividades-diarias/activity-entry-panel";
import { ReportHistory } from "@/app/platform/actividades-diarias/report-history";
import { fetchActivityRecords } from "@/app/platform/actividades-diarias/activity-records";

export const dynamic = "force-dynamic";

async function fetchCatalogos(client: SupabaseClient): Promise<ActividadesCatalogos> {
  const [puestos, turnos, tipos, areas, tiposActividad, actividades, asignaciones, tiposArea] =
    await Promise.all([
      client.from("puesto").select("id_puesto, nombre").eq("activo", true).order("nombre"),
      client.from("turno").select("id_turno, nombre").eq("activo", true).order("nombre"),
      client.from("tipo").select("id_tipo, clave, descripcion").eq("activo", true).order("clave"),
      client.from("area").select("id_area, nombre").eq("activo", true).order("nombre"),
      client.from("tipo_actividad").select("id_tipo_actividad, nombre").order("nombre"),
      client
        .from("actividad")
        .select("id_actividad, nombre, id_tipo_actividad")
        .eq("activo", true)
        .order("nombre"),
      client.from("actividad_asignacion").select("id_actividad, id_tipo, id_area"),
      client
        .from("tipo_area")
        .select("id_tipo, id_area, orden")
        .eq("activo", true)
        .order("orden"),
    ]);

  return {
    puestos: puestos.data ?? [],
    turnos: turnos.data ?? [],
    tipos: tipos.data ?? [],
    areas: areas.data ?? [],
    tiposActividad: tiposActividad.data ?? [],
    actividades: actividades.data ?? [],
    asignaciones: asignaciones.data ?? [],
    tiposArea: tiposArea.data ?? [],
  } as ActividadesCatalogos;
}

export default async function ActividadesDiariasPage() {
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

  const admin =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const [catalogos, rows] = await Promise.all([
    fetchCatalogos(admin ?? supabase),
    fetchActivityRecords({
      supabase,
      admin,
      userId: user.id,
      classification: "diaria",
    }),
  ]);

  const sections = buildActividadesSections(role);

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <div className="mx-auto w-full max-w-6xl px-2 py-4 md:px-6 md:py-6">
        <div className="mb-7 flex flex-col gap-5 border-b border-[#e7eaf0] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7c8595]">
              Módulo de actividades
            </p>
            <h1 className="text-[30px] font-semibold tracking-[-0.04em] text-[#172033]">
              Reporte diario de actividades
            </h1>
            <p className="mt-1.5 max-w-xl text-[14px] leading-6 text-[#707a8d]">
              Consulta los reportes de tus turnos anteriores. Cada tarjeta es el reporte del día y
              del turno, no la lista suelta de actividades.
            </p>
          </div>
          <ActivityEntryPanel
            title="Nuevo reporte del turno"
            description="Captura fecha, turno, puesto y tipo, registra la actividad con su evidencia y sigue agregando las demás sin salir de esta pantalla."
            buttonLabel="Registrar actividad"
          >
            <SupervisorView userId={user.id} catalogos={catalogos} />
          </ActivityEntryPanel>
        </div>

        <ReportHistory
          rows={rows}
          emptyDescription="Cuando registres las actividades de un turno, aquí verás el reporte de ese día y de ese turno."
        />
      </div>
    </PlatformShell>
  );
}
