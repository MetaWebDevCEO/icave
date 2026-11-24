"use server";

import {
  createClient as createSupabaseAdminClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";

const DEFAULT_AVATAR_BUCKET = "avatars";
const SIGNED_URL_TTL_SECONDS = 60 * 30;

/**
 * Devuelve la URL firmada del avatar del usuario autenticado.
 *
 * Se resuelve en el servidor para no depender de la sesión del navegador ni
 * de las políticas del bucket desde el cliente. Si no hay foto, devuelve
 * `null` y el sidebar muestra las iniciales.
 */
export async function getMyAvatarUrl(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || url.includes("__REPLACE_ME__")) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const metadata =
    user.user_metadata && typeof user.user_metadata === "object"
      ? (user.user_metadata as Record<string, unknown>)
      : null;

  const bucket =
    metadata && typeof metadata.avatar_bucket === "string" && metadata.avatar_bucket.trim()
      ? metadata.avatar_bucket.trim()
      : DEFAULT_AVATAR_BUCKET;
  const path =
    metadata && typeof metadata.avatar_path === "string" ? metadata.avatar_path.trim() : "";
  // URL directa guardada en metadata, usada como respaldo.
  const directUrl =
    metadata && typeof metadata.avatar_url === "string" ? metadata.avatar_url.trim() : "";

  if (!path) return directUrl || null;

  const admin: SupabaseClient =
    serviceKey && !serviceKey.includes("__REPLACE_ME__")
      ? createSupabaseAdminClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : supabase;

  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) return directUrl || null;
  return data.signedUrl;
}
