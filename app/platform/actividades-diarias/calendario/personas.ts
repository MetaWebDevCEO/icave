import type { SupabaseClient } from "@supabase/supabase-js";
import { personaVisible } from "@/app/platform/actividades-diarias/catalogo-reporte";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";

const AVATAR_BUCKET = "avatars";
const AVATAR_EXPIRES_SECONDS = 60 * 60;

export type CalendarioPersona = {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
};

type AuthUser = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
};

function metadataText(metadata: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function displayName(user: AuthUser | null, email: string | null) {
  const metadata = { ...user?.app_metadata, ...user?.user_metadata };
  const name = metadataText(metadata, ["full_name", "display_name", "name"]);
  if (name) return name;
  if (email) return personaVisible({ user_email: email });
  return "Supervisor";
}

async function signedAvatar(
  client: SupabaseClient,
  metadata: Record<string, unknown>,
): Promise<string | null> {
  const fallback = metadataText(metadata, ["avatar_url", "picture", "photo_url"]);
  const avatarPath = metadataText(metadata, ["avatar_path"]);
  if (!avatarPath) return fallback;

  const bucket = metadataText(metadata, ["avatar_bucket"]) || AVATAR_BUCKET;
  try {
    const result = await client.storage.from(bucket).createSignedUrl(avatarPath, AVATAR_EXPIRES_SECONDS);
    if (!result.error && result.data?.signedUrl) return result.data.signedUrl;
  } catch {
    /* mantiene fallback */
  }
  return fallback;
}

export async function fetchCalendarioPersonas({
  client,
  admin,
  rows,
  currentUser,
}: {
  client: SupabaseClient;
  admin: SupabaseClient | null;
  rows: ActividadDiariaRow[];
  currentUser?: AuthUser | null;
}): Promise<Record<string, CalendarioPersona>> {
  const ids = Array.from(new Set(rows.map((row) => row.user_id).filter(Boolean)));
  const emailById = new Map<string, string>();
  for (const row of rows) {
    const email = (row.user_email ?? "").trim();
    if (row.user_id && email && !emailById.has(row.user_id)) emailById.set(row.user_id, email);
  }

  const authById = new Map<string, AuthUser>();
  if (currentUser?.id) authById.set(currentUser.id, currentUser);

  if (admin) {
    await Promise.all(
      ids.map(async (id) => {
        if (authById.has(id)) return;
        try {
          const result = await admin.auth.admin.getUserById(id);
          if (!result.error && result.data.user) {
            authById.set(id, result.data.user as AuthUser);
          }
        } catch {
          /* el reporte sigue mostrando el nombre derivado del correo */
        }
      }),
    );
  }

  const storage = admin ?? client;
  const personas = await Promise.all(
    ids.map(async (id): Promise<CalendarioPersona> => {
      const user = authById.get(id) ?? null;
      const email = user?.email?.trim() || emailById.get(id) || null;
      const metadata = { ...user?.app_metadata, ...user?.user_metadata };
      return {
        id,
        name: displayName(user, email),
        email,
        avatarUrl: await signedAvatar(storage, metadata),
      };
    }),
  );

  return Object.fromEntries(personas.map((persona) => [persona.id, persona]));
}
