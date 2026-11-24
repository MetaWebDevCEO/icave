import { redirect } from "next/navigation";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../sections";
import {
  ExtraordinariasForm,
  type ExtraordinariasCatalogos,
} from "@/app/platform/actividades-diarias/extraordinarias/extraordinarias-form";
import { ActivityEntryPanel } from "@/app/platform/actividades-diarias/activity-entry-panel";
import { ActivityRecordsList } from "@/app/platform/actividades-diarias/activity-records-list";
import { fetchActivityRecords } from "@/app/platform/actividades-diarias/activity-records";

export const dynamic = "force-dynamic";

async function fetchCatalogos(client: SupabaseClient): Promise<ExtraordinariasCatalogos> {
  const [puestos, turnos, tipos, areas] = await Promise.all([
    client.from("puesto").select("id_puesto, nombre").eq("activo", true).order("nombre"),
    client.from("turno").select("id_turno, nombre").eq("activo", true).order("nombre"),
    client.from("tipo").select("id_tipo, clave, descripcion").eq("activo", true).order("clave"),
    client.from("area").select("id_area, nombre").eq("activo", true).order("nombre"),
  ]);

  return {
    puestos: puestos.data ?? [],
    turnos: turnos.data ?? [],
    tipos: tipos.data ?? [],
    areas: areas.data ?? [],
  } as ExtraordinariasCatalogos;
}

export default async function ActividadesExtraordinariasPage() {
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
      classification: "extraordinaria",
    }),
  ]);
  const role = await resolveRoleForUser(supabase, user.id, { email: user.email ?? null });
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
              Otras Actividades
            </h1>
            <p className="mt-1.5 max-w-xl text-[14px] leading-6 text-[#707a8d]">
              Consulta tus actividades extraordinarias registradas y agrega nuevos reportes desde
              el formulario lateral.
            </p>
          </div>
          <ActivityEntryPanel
            title="Nueva otra actividad"
            description="Captura los datos del turno una vez y agrega cada actividad extraordinaria. Los datos del turno se conservan entre capturas."
            buttonLabel="Registrar actividad"
          >
            <ExtraordinariasForm catalogos={catalogos} userId={user.id} />
          </ActivityEntryPanel>
        </div>

        <ActivityRecordsList
          rows={rows}
          emptyDescription="Cuando registres una actividad extraordinaria, aparecerá aquí con su fecha, detalles y PDF adjunto."
        />
      </div>
    </PlatformShell>
  );
}
