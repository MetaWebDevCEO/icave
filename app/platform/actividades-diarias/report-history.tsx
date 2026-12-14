import { formatCalendarDateShort } from "@/lib/calendar-date";
import {
  groupReportes,
  nombreActividadVisible,
  type ReporteDiario,
} from "@/app/platform/actividades-diarias/catalogo-reporte";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";
import { FileText } from "@/components/ui/icons";

function evidenciaHref(row: ActividadDiariaRow) {
  const name = row.file_name?.trim() || row.file_path?.split("/").pop() || "evidencia";
  return `/platform/actividades-diarias/download/${encodeURIComponent(name)}?id=${row.id}`;
}

function ReporteCard({ reporte }: { reporte: ReporteDiario }) {
  return (
    <details className="group px-5 py-5 sm:px-7">
      <summary className="cursor-pointer list-none">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <time className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#71817a]">
            {formatCalendarDateShort(reporte.fecha)}
          </time>
          <span className="h-1 w-1 rounded-full bg-[#c4cad5]" aria-hidden="true" />
          <span className="text-xs font-medium text-[#315b90]">{reporte.turno}</span>
        </div>
        <h3 className="mt-1.5 text-[16px] font-semibold tracking-[-0.02em] text-[#202d45]">
          Reporte del turno
        </h3>
        <p className="mt-1 text-sm text-[#788293]">
          {reporte.puesto} · {reporte.tipo} · {reporte.actividades.length}{" "}
          {reporte.actividades.length === 1 ? "actividad" : "actividades"}
        </p>
      </summary>
      <ul className="mt-4 grid gap-2 border-t border-[#edf0f5] pt-4">
        {reporte.actividades.map((row) => {
          const href = evidenciaHref(row);
          return (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f9fd] px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#202d45]">{nombreActividadVisible(row)}</p>
                <p className="text-xs text-[#7c8595]">
                  {row.area?.nombre || row.subcategoria_actividad || row.categoria_actividad || "Sin área"}
                </p>
              </div>
              {row.file_path ? (
                <span className="flex shrink-0 items-center gap-3 text-xs font-semibold">
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#003373] transition hover:text-[#0A4A9E] hover:underline"
                  >
                    Ver
                  </a>
                  <a
                    href={`${href}&disposition=attachment`}
                    className="text-[#586174] transition hover:text-[#172033] hover:underline"
                  >
                    Descargar
                  </a>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#8b94a3]">
                  <FileText size={14} />
                  Sin evidencia
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export function ReportHistory({
  rows,
  emptyDescription,
}: {
  rows: ActividadDiariaRow[];
  emptyDescription: string;
}) {
  const reportes = groupReportes(rows);

  return (
    <section className="overflow-hidden rounded-[1.65rem] border border-[#e5e8ef] bg-white shadow-[0_2px_8px_rgba(18,32,56,0.035)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f5] px-5 py-4 sm:px-7">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8791a1]">
            Historial
          </p>
          <h2 className="mt-0.5 text-base font-semibold tracking-[-0.02em] text-[#172033]">
            Reportes del turno
          </h2>
        </div>
        <span className="rounded-full bg-[#eaf0fb] px-3 py-1.5 text-xs font-medium text-[#315b90]">
          {reportes.length} {reportes.length === 1 ? "reporte" : "reportes"}
        </span>
      </header>

      {reportes.length === 0 ? (
        <div className="px-6 py-14 text-center sm:py-16">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef3fb] text-[#6384b2]">
            <FileText size={21} />
          </span>
          <h3 className="mt-4 text-base font-semibold text-[#253247]">
            Todavía no hay reportes registrados
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[#7b8494]">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#edf0f5]">
          {reportes.map((reporte) => (
            <ReporteCard key={reporte.key} reporte={reporte} />
          ))}
        </div>
      )}
    </section>
  );
}
