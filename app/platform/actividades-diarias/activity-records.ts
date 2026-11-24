import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";

const EXTRAORDINARIA_TIPO_ACTIVIDAD_ID = 3;
const ROW_SELECT =
  "*, puesto(nombre), turno(nombre), tipo(clave, descripcion), area(nombre), tipo_actividad(nombre), actividad(nombre)";

export async function fetchActivityRecords({
  supabase,
  admin,
  userId,
  classification,
}: {
  supabase: SupabaseClient;
  admin: SupabaseClient | null;
  userId: string;
  classification: "diaria" | "extraordinaria";
}): Promise<ActividadDiariaRow[]> {
  const build = (client: SupabaseClient) => {
    let query = client
      .from("actividades_diarias")
      .select(ROW_SELECT)
      .eq("user_id", userId);

    query =
      classification === "extraordinaria"
        ? query.eq("id_tipo_actividad", EXTRAORDINARIA_TIPO_ACTIVIDAD_ID)
        : query.or(
            `id_tipo_actividad.is.null,id_tipo_actividad.neq.${EXTRAORDINARIA_TIPO_ACTIVIDAD_ID}`,
          );

    return query.order("fecha", { ascending: false }).order("created_at", { ascending: false });
  };

  let result = await build(admin ?? supabase);
  if (result.error && admin) result = await build(supabase);
  if (result.error) {
    console.error(
      `[actividades-diarias/${classification}] No se pudieron cargar los registros:`,
      result.error.message,
    );
  }

  return (result.data ?? []) as unknown as ActividadDiariaRow[];
}

/** Todas las actividades de un usuario (diarias + extraordinarias), sin filtro. */
export async function fetchAllActivityRecords({
  supabase,
  admin,
  userId,
}: {
  supabase: SupabaseClient;
  admin: SupabaseClient | null;
  userId: string;
}): Promise<ActividadDiariaRow[]> {
  const build = (client: SupabaseClient) =>
    client
      .from("actividades_diarias")
      .select(ROW_SELECT)
      .eq("user_id", userId)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false });

  let result = await build(admin ?? supabase);
  if (result.error && admin) result = await build(supabase);
  if (result.error) {
    console.error(
      "[actividades-diarias/all] No se pudieron cargar los registros:",
      result.error.message,
    );
  }

  return (result.data ?? []) as unknown as ActividadDiariaRow[];
}
