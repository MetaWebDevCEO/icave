import type { SupabaseClient } from "@supabase/supabase-js";

export type PlatformNotificationInput = {
  userEmail: string | null | undefined;
  type: string;
  title: string;
  body?: string | null;
  assignmentId?: string | null;
  href?: string | null;
};

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/**
 * Inserta una notificación interna. Best-effort: no tumba el flujo
 * si la tabla no existe o el correo falta.
 */
export async function createPlatformNotification(
  client: SupabaseClient,
  input: PlatformNotificationInput
): Promise<boolean> {
  const email = normalizeEmail(input.userEmail);
  if (!email) return false;

  try {
    const { error } = await client.from("notificaciones").insert({
      user_email: email,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      assignment_id: input.assignmentId ?? null,
      href: input.href ?? null,
    });
    if (error) {
      console.error("[notificaciones] insert:", error.message);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[notificaciones] insert:", error);
    return false;
  }
}

/** Resuelve el correo de un usuario auth por id (service role). */
export async function resolveUserEmailById(
  admin: SupabaseClient | null,
  userId: string | null | undefined
): Promise<string | null> {
  const id = String(userId ?? "").trim();
  if (!admin || !id) return null;
  try {
    const { data, error } = await admin.auth.admin.getUserById(id);
    if (error) return null;
    return normalizeEmail(data.user?.email) || null;
  } catch {
    return null;
  }
}
