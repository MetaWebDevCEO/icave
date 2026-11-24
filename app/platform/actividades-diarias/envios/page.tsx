import { redirect } from "next/navigation";
import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../sections";
import { tipoLabel, type ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";
import { formatCalendarDateShort } from "@/lib/calendar-date";
import { FileText } from "@/components/ui/icons";

export const dynamic = "force-dynamic";

const ROW_SELECT =
  "*, puesto(nombre), turno(nombre), tipo(clave, descripcion), area(nombre), tipo_actividad(nombre), actividad(nombre)";

/** Registros enviados por el propio supervisor (actividades diarias y extraordinarias). */
async function fetchMisEnvios(
  supabase: SupabaseClient,
  admin: SupabaseClient | null,
  userId: string,
): Promise<ActividadDiariaRow[]> {
  const build = (client: SupabaseClient) =>
    client
      .from("actividades_diarias")
      .select(ROW_SELECT)
      .eq("user_id", userId)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false });

  let res = await build(supabase);
  if ((res.error || !res.data) && admin) {
    res = await build(admin);
  }
  if (res.error) {
    console.error("[actividades-diarias/envios] No se pudieron cargar:", res.error.message);
  }
  return (res.data ?? []) as unknown as ActividadDiariaRow[];
}

export default async function MisEnviosPage() {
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

  const role = await resolveRoleForUser(supabase, user.id, { email: user.email ?? null });
  const sections = buildActividadesSections(role);
  const rows = await fetchMisEnvios(supabase, admin, user.id);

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
              Mis envíos
            </h1>
            <p className="mt-1 text-[15px] text-[#5f6775]">
              Registros de actividades diarias y extraordinarias que has enviado.
            </p>
          </div>
          <span className="text-sm text-[#697386]">
            {rows.length} registro{rows.length === 1 ? "" : "s"}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d9dee7] bg-white px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-[#172033]">Aún no tienes envíos</h2>
            <p className="mt-1 text-sm text-[#697386]">
              Cuando registres una actividad diaria u otra actividad, aparecerá aquí.
            </p>
          </div>
        ) : (
          <section className="rounded-[1.75rem] border border-[#e6e8ec] bg-white shadow-[0_1px_2px_rgba(20,20,20,0.04)]">
            <div className="overflow-x-auto px-2 pb-2 pt-4 sm:px-4">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#eceef2] text-xs uppercase tracking-[0.06em] text-[#8b93a1]">
                    <th className="px-3 py-3 font-medium">Fecha</th>
                    <th className="px-3 py-3 font-medium">Puesto</th>
                    <th className="px-3 py-3 font-medium">Turno</th>
                    <th className="px-3 py-3 font-medium">Tipo</th>
                    <th className="px-3 py-3 font-medium">Tipo act.</th>
                    <th className="px-3 py-3 font-medium">Área</th>
                    <th className="px-3 py-3 font-medium">Actividad</th>
                    <th className="px-3 py-3 font-medium">PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const pdfName =
                      row.file_name?.trim() ||
                      row.file_path?.split("/").pop() ||
                      "actividad.pdf";
                    const pdfBase = `/platform/actividades-diarias/download/${encodeURIComponent(
                      pdfName,
                    )}?id=${row.id}`;

                    return (
                      <tr
                        key={row.id}
                        className="border-b border-[#f2f3f6] align-top last:border-0"
                      >
                        <td className="whitespace-nowrap px-3 py-3.5 text-[#2b2926]">
                          {formatCalendarDateShort(row.fecha)}
                        </td>
                        <td className="px-3 py-3.5 text-[#2b2926]">
                          {row.puesto?.nombre || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-[#5f6775]">
                          {row.turno?.nombre || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-[#5f6775]">
                          {tipoLabel(row.tipo) || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-[#5f6775]">
                          {row.tipo_actividad?.nombre || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5 text-[#5f6775]">
                          {row.area?.nombre || "—"}
                        </td>
                        <td className="px-3 py-3.5 text-[#2b2926]">
                          {row.nombre_actividad || row.actividad?.nombre || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3.5">
                          {row.file_path ? (
                            <div className="space-y-1.5">
                              <span
                                className="block max-w-[220px] truncate font-medium text-[#2b2926]"
                                title={pdfName}
                              >
                                {pdfName}
                              </span>
                              <div className="flex items-center gap-3">
                                <a
                                  href={pdfBase}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-[#003373] hover:text-[#0A4A9E] hover:underline"
                                >
                                  <FileText size={15} />
                                  Ver
                                </a>
                                <a
                                  href={`${pdfBase}&disposition=attachment`}
                                  className="text-[#2b2926] hover:underline"
                                >
                                  Descargar
                                </a>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#b4bac4]">Sin adjunto</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </PlatformShell>
  );
}
