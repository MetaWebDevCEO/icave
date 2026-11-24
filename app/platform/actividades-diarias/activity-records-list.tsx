import { formatCalendarDateShort } from "@/lib/calendar-date";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";
import { FileText } from "@/components/ui/icons";

export function ActivityRecordsList({
  rows,
  emptyDescription,
}: {
  rows: ActividadDiariaRow[];
  emptyDescription: string;
}) {
  return (
    <section className="overflow-hidden rounded-[1.65rem] border border-[#e5e8ef] bg-white shadow-[0_2px_8px_rgba(18,32,56,0.035)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f5] px-5 py-4 sm:px-7">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8791a1]">
            Historial
          </p>
          <h2 className="mt-0.5 text-base font-semibold tracking-[-0.02em] text-[#172033]">
            Actividades registradas
          </h2>
        </div>
        <span className="rounded-full bg-[#eaf0fb] px-3 py-1.5 text-xs font-medium text-[#315b90]">
          {rows.length} {rows.length === 1 ? "registro" : "registros"}
        </span>
      </header>

      {rows.length === 0 ? (
        <div className="px-6 py-14 text-center sm:py-16">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef3fb] text-[#6384b2]">
            <FileText size={21} />
          </span>
          <h3 className="mt-4 text-base font-semibold text-[#253247]">
            Todavía no hay actividades registradas
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[#7b8494]">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#edf0f5]">
          {rows.map((row) => {
            const pdfName =
              row.file_name?.trim() || row.file_path?.split("/").pop() || "actividad.pdf";
            const pdfHref = `/platform/actividades-diarias/download/${encodeURIComponent(
              pdfName,
            )}?id=${row.id}`;
            const activityName =
              row.nombre_actividad ||
              row.actividad?.nombre ||
              row.subcategoria_actividad ||
              row.categoria_actividad ||
              "Actividad registrada";
            const classification =
              row.categoria_actividad || row.tipo_actividad?.nombre || "Actividad diaria";

            return (
              <article
                key={row.id}
                className="grid gap-4 px-5 py-5 transition-colors hover:bg-[#fcfcfd] sm:px-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <time className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71817a]">
                      {formatCalendarDateShort(row.fecha)}
                    </time>
                    <span className="h-1 w-1 rounded-full bg-[#c4cad5]" aria-hidden="true" />
                    <span className="text-xs text-[#7c8595]">
                      {row.turno?.nombre || "Turno sin especificar"}
                    </span>
                  </div>
                  <h3 className="mt-1.5 break-words text-[16px] font-semibold tracking-[-0.02em] text-[#202d45]">
                    {activityName}
                  </h3>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#eef3fb] px-2 py-1 text-[11px] font-medium text-[#315b90]">
                      {classification}
                    </span>
                    {row.puesto?.nombre && (
                      <span className="text-xs text-[#788293]">{row.puesto.nombre}</span>
                    )}
                    {row.area?.nombre && (
                      <>
                        <span className="h-1 w-1 rounded-full bg-[#c8cfda]" aria-hidden="true" />
                        <span className="text-xs text-[#788293]">{row.area.nombre}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center md:justify-end">
                  {row.file_path ? (
                    <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e7eaf0] bg-[#fcfcfd] px-3.5 py-2.5 md:w-auto md:justify-start">
                      <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-[#697387]">
                        <FileText size={15} />
                        <span className="max-w-[180px] truncate" title={pdfName}>
                          {pdfName}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3 text-xs font-semibold">
                        <a
                          href={pdfHref}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#003373] transition hover:text-[#0A4A9E] hover:underline"
                        >
                          Ver PDF
                        </a>
                        <a
                          href={`${pdfHref}&disposition=attachment`}
                          className="text-[#586174] transition hover:text-[#172033] hover:underline"
                        >
                          Descargar
                        </a>
                      </span>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-2 rounded-xl bg-[#f7f8fa] px-3.5 py-2.5 text-xs text-[#8b94a3]">
                      <FileText size={14} />
                      Sin PDF adjunto
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
