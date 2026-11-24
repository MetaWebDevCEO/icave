import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { resolveRoleForUser } from "@/lib/platform-roles";
import { PlatformShell } from "@/app/platform/platform-shell";
import { buildActividadesSections } from "../sections";

export const dynamic = "force-dynamic";

export default async function ActividadesOrdinariasPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const role = await resolveRoleForUser(supabase, user.id, { email: user.email ?? null });
  const sections = buildActividadesSections(role);

  return (
    <PlatformShell
      sections={sections}
      currentUserId={user.id}
      currentUserEmail={user.email ?? undefined}
    >
      <div className="mx-auto w-full max-w-6xl px-2 py-4 md:px-6 md:py-6">
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[#141414]">
          Actividades Ordinarias
        </h1>
      </div>
    </PlatformShell>
  );
}
