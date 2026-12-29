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
import { formatCalendarDateLong } from "@/lib/calendar-date";
import { DashboardBoard, type BoardItem } from "@/app/platform/actividades-diarias/dashboard/dashboard-board";
import { fetchCalendarioPersonas } from "@/app/platform/actividades-diarias/calendario/personas";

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

function dayKey(fecha: string | null) {
  return /^(\d{4}-\d{2}-\d{2})/.exec((fecha ?? "").trim())?.[1] ?? "";
}

function mexicoTodayKey() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(key: string, delta: number) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function personaName(email: string | null) {
  const words = (email ?? "").split("@")[0]?.split(/[._-]+/).filter(Boolean) ?? [];
  if (words.length === 0) return "Equipo";
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

function toBoardItem(row: ActividadDiariaRow): BoardItem | null {
  const fecha = dayKey(row.fecha);
  if (!fecha) return null;
  return {
    id: row.id,
    title:
      row.nombre_actividad?.trim() ||
      row.actividad?.nombre?.trim() ||
      row.categoria_actividad?.trim() ||
      "Actividad",
    area: row.area?.nombre?.trim() || "Sin área",
    turno: row.turno?.nombre?.trim() || "Sin turno",
    tipo: tipoLabel(row.tipo) || "Sin tipo",
    persona: personaName(row.user_email),
    evidencia: Boolean(row.file_path),
    fecha,
  };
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
  const keys = Array.from(new Set(rows.map((row) => dayKey(row.fecha)).filter(Boolean))).sort((a, b) =>
    b.localeCompare(a)
  );
  const selectedKey = keys.includes(todayKey) ? todayKey : (keys[0] ?? todayKey);
  const windowStart = addDays(selectedKey, -96);
  const items = rows
    .map(toBoardItem)
    .filter((item): item is BoardItem => item !== null && item.fecha >= windowStart && item.fecha <= selectedKey);

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <DashboardBoard
        esRevisor={role === "revisor"}
        fechaLabel={formatCalendarDateLong(selectedKey)}
        selectedKey={selectedKey}
        todayKey={todayKey}
        isToday={selectedKey === todayKey}
        userLabel={user.email ?? "Usuario"}
        items={items}
        rows={rows}
        personas={personas}
      />
    </PlatformShell>
  );
}
