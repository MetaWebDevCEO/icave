import type { SupabaseClient } from "@supabase/supabase-js";

const AVATAR_EXPIRES_SECONDS = 60 * 30;
const DEFAULT_BUCKET = "avatars";

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

type AuthUserLike = {
  id?: string;
  email?: string | null;
  user_metadata?: unknown;
};

type AvatarEntry = {
  key: string;
  bucket: string;
  path: string;
  fallback: string | null;
};

function metaOf(user: AuthUserLike) {
  return user.user_metadata && typeof user.user_metadata === "object"
    ? (user.user_metadata as Record<string, unknown>)
    : {};
}

function avatarParts(meta: Record<string, unknown>) {
  const bucket =
    typeof meta.avatar_bucket === "string" && meta.avatar_bucket.trim()
      ? meta.avatar_bucket.trim()
      : DEFAULT_BUCKET;
  const path =
    typeof meta.avatar_path === "string" && meta.avatar_path.trim()
      ? meta.avatar_path.trim()
      : "";
  const fallback =
    (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
    (typeof meta.picture === "string" && meta.picture.trim()) ||
    null;
  return { bucket, path, fallback };
}

function displayNameOf(email: string | null, meta: Record<string, unknown>) {
  const fromMeta =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.display_name === "string" && meta.display_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "";
  if (fromMeta) return fromMeta;
  if (email) return email.split("@")[0] || email;
  return "Revisor";
}

async function signAvatars(
  admin: SupabaseClient,
  entries: AvatarEntry[]
): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const resolved = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.path) return [entry.key, entry.fallback] as const;
      try {
        const signed = await admin.storage
          .from(entry.bucket)
          .createSignedUrl(entry.path, AVATAR_EXPIRES_SECONDS);
        return [entry.key, signed.data?.signedUrl ?? entry.fallback] as const;
      } catch {
        return [entry.key, entry.fallback] as const;
      }
    })
  );
  for (const [key, url] of resolved) out.set(key, url);
  return out;
}

/**
 * Resuelve URLs de avatar (firmadas o fallback) por email a partir de auth.users.
 */
export async function resolveAvatarUrlByEmail(
  admin: SupabaseClient | null,
  emails: Iterable<string>
): Promise<Map<string, string | null>> {
  const needed = new Set(
    Array.from(emails, (email) => normalizeEmail(email)).filter(Boolean)
  );
  const out = new Map<string, string | null>();
  for (const email of needed) out.set(email, null);
  if (!admin || needed.size === 0) return out;

  const entries: AvatarEntry[] = [];

  try {
    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 500 });
    for (const user of (listed.data?.users ?? []) as AuthUserLike[]) {
      const email = normalizeEmail(user.email);
      if (!email || !needed.has(email)) continue;
      if (entries.some((e) => e.key === email)) continue;
      const { bucket, path, fallback } = avatarParts(metaOf(user));
      entries.push({ key: email, bucket, path, fallback });
    }
  } catch {
    return out;
  }

  const signed = await signAvatars(admin, entries);
  for (const [email, url] of signed) out.set(email, url);
  return out;
}

export type ReviewerProfile = {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
};

/**
 * Resuelve perfiles de revisor (nombre + avatar) por user id.
 */
export async function resolveReviewerProfilesById(
  admin: SupabaseClient | null,
  ids: Iterable<string>
): Promise<Map<string, ReviewerProfile>> {
  const needed = new Set(
    Array.from(ids, (id) => String(id ?? "").trim()).filter(Boolean)
  );
  const out = new Map<string, ReviewerProfile>();
  if (!admin || needed.size === 0) return out;

  type Pending = {
    id: string;
    email: string | null;
    displayName: string;
    bucket: string;
    path: string;
    fallback: string | null;
  };

  const pending: Pending[] = [];

  try {
    const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 500 });
    for (const user of (listed.data?.users ?? []) as AuthUserLike[]) {
      const id = String(user.id ?? "").trim();
      if (!id || !needed.has(id)) continue;
      const meta = metaOf(user);
      const email = normalizeEmail(user.email) || null;
      const { bucket, path, fallback } = avatarParts(meta);
      pending.push({
        id,
        email,
        displayName: displayNameOf(email, meta),
        bucket,
        path,
        fallback,
      });
    }
  } catch {
    return out;
  }

  const signed = await signAvatars(
    admin,
    pending.map((p) => ({
      key: p.id,
      bucket: p.bucket,
      path: p.path,
      fallback: p.fallback,
    }))
  );

  for (const p of pending) {
    out.set(p.id, {
      id: p.id,
      email: p.email,
      displayName: p.displayName,
      avatarUrl: signed.get(p.id) ?? p.fallback,
    });
  }

  return out;
}

export function attachAvatarsToAssignments<
  T extends { assigned_to_email?: string | null },
>(
  assignments: T[],
  avatarUrlByEmail: Map<string, string | null>
): Array<T & { avatar_url: string | null }> {
  return assignments.map((row) => {
    const email = normalizeEmail(row.assigned_to_email);
    return {
      ...row,
      avatar_url: email ? (avatarUrlByEmail.get(email) ?? null) : null,
    };
  });
}

export function attachReviewersToAssignments<
  T extends { revisor_id?: string | null },
>(
  assignments: T[],
  profilesById: Map<string, ReviewerProfile>
): Array<
  T & {
    revisor_email: string | null;
    revisor_display_name: string | null;
    revisor_avatar_url: string | null;
  }
> {
  return assignments.map((row) => {
    const id = String(row.revisor_id ?? "").trim();
    const profile = id ? profilesById.get(id) : undefined;
    return {
      ...row,
      revisor_email: profile?.email ?? null,
      revisor_display_name: profile?.displayName ?? null,
      revisor_avatar_url: profile?.avatarUrl ?? null,
    };
  });
}
