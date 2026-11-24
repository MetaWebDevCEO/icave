import { NotificacionesPage } from "@/app/platform/settings/notificaciones/notificaciones-page";
import { normalizeModuleContext } from "@/app/platform/module-sections";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const from = normalizeModuleContext((await searchParams)?.from);
  return (
    <NotificacionesPage
      basePath="/platform/settings/notificaciones"
      from={from}
    />
  );
}
