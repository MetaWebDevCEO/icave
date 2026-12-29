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
import { ActividadesCalendarioView } from "./calendario-view";
import { fetchCalendarioPersonas } from "./personas";

export const dynamic = "force-dynamic";

const ROW_SELECT =
  "*, puesto(nombre), turno(nombre), tipo(clave, descripcion), area(nombre), tipo_actividad(nombre), actividad(nombre)";

async function fetchActividades(
  supabase: SupabaseClient,
  admin: SupabaseClient | null,
  role: UserRole,
  userId: string,
): Promise<ActividadDiariaRow[]> {
  const build = (client: SupabaseClient) => {
    const base = client.from("actividades_diarias").select(ROW_SELECT);
    const filtered = role === "revisor" ? base : base.eq("user_id", userId);
    return filtered
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false });
  };

  let res = role === "revisor" && admin ? await build(admin) : await build(supabase);
  if ((res.error || !res.data || (role === "revisor" && res.data.length === 0)) && admin) {
    res = await build(admin);
  }
  if (res.error) {
    console.error("[actividades-diarias/calendario] No se pudieron cargar:", res.error.message);
  }
  return (res.data ?? []) as unknown as ActividadDiariaRow[];
}

function mexicoTodayKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function ActividadesCalendarioPage() {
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
  const personas = await fetchCalendarioPersonas({
    client: supabase,
    admin,
    rows,
    currentUser: {
      id: user.id,
      email: user.email ?? null,
      user_metadata:
        user.user_metadata && typeof user.user_metadata === "object"
          ? (user.user_metadata as Record<string, unknown>)
          : null,
    },
  });
  const todayKey = mexicoTodayKey();
  const [yearStr, monthStr] = todayKey.split("-");

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <ActividadesCalendarioView
        rows={rows}
        personas={personas}
        esRevisor={role === "revisor"}
        initialYear={Number(yearStr)}
        initialMonth={Number(monthStr) - 1}
        todayKey={todayKey}
      />
    </PlatformShell>
  );
}
