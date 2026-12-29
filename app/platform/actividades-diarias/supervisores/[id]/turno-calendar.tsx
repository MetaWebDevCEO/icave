"use client";

import { useMemo, useState } from "react";
import {
  groupReportes,
  nombreActividadVisible,
  type ReporteDiario,
} from "@/app/platform/actividades-diarias/catalogo-reporte";
import {
  detalleActividadLabel,
  type ActividadDiariaRow,
} from "@/app/platform/actividades-diarias/tipos";
import { formatCalendarDateLong } from "@/lib/calendar-date";
import { Avatar } from "@/components/ui/avatar";
import { ChevronLeft, ChevronRight, FileText, X } from "@/components/ui/icons";
import type { CalendarioPersona } from "@/app/platform/actividades-diarias/calendario/personas";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function extractDateKey(fecha: string | null | undefined, createdAt?: string | null): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec((fecha ?? "").trim());
  if (match) return match[1];
  if (createdAt) {
    const d = new Date(createdAt);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
        d.getUTCDate(),
      ).padStart(2, "0")}`;
    }
  }
  return "";
}

function turnoTone(turno: string): string {
  const t = turno.toLowerCase();
  if (t.includes("1") || t.includes("matut") || t.includes("prim") || t.includes("mañ")) {
    return "bg-[#EAF0FB] text-[#003373] border-[#c8dbf6] hover:bg-[#dce8fa]";
  }
  if (t.includes("2") || t.includes("vesp") || t.includes("seg") || t.includes("tard")) {
    return "bg-[#E6F6FD] text-[#006fa3] border-[#bae3f7] hover:bg-[#d4effb]";
  }
  if (t.includes("3") || t.includes("noct") || t.includes("terc") || t.includes("noch")) {
    return "bg-[#081a33] text-white border-[#081a33] hover:bg-[#0d274b]";
  }
  return "bg-[#f1f4f9] text-[#1f3150] border-[#d8e0ec] hover:bg-[#e5ecf7]";
}

function groupReportesByTurno(reportes: ReporteDiario[]) {
  const groups = new Map<string, ReporteDiario[]>();
  for (const reporte of reportes) {
    const list = groups.get(reporte.turno) ?? [];
    list.push(reporte);
    groups.set(reporte.turno, list);
  }
  return Array.from(groups.entries()).map(([turno, grouped]) => ({
    turno,
    reportes: grouped,
  }));
}

function evidenciaHref(row: ActividadDiariaRow) {
  const name = row.file_name?.trim() || row.file_path?.split("/").pop() || "evidencia.pdf";
  return `/platform/actividades-diarias/download/${encodeURIComponent(name)}?id=${row.id}`;
}

export function SupervisorTurnoCalendar({
  rows,
  initialYear,
  initialMonth,
  todayKey,
  title,
  fitViewport = false,
  personas = {},
}: {
  rows: ActividadDiariaRow[];
  initialYear: number;
  initialMonth: number; // 0-indexed (0 = Jan)
  todayKey: string; // YYYY-MM-DD
  showPersona?: boolean;
  title?: string;
  fitViewport?: boolean;
  personas?: Record<string, CalendarioPersona>;
}) {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [selectedTurno, setSelectedTurno] = useState<{
    dateKey: string;
    turno: string;
    reportes: ReporteDiario[];
  } | null>(null);

  const reportes = useMemo(() => groupReportes(rows), [rows]);

  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  const reportesByDay = useMemo(() => {
    const map = new Map<string, ReporteDiario[]>();
    for (const rep of reportes) {
      const key = extractDateKey(rep.fecha, rep.actividades[0]?.created_at);
      if (!key || !key.startsWith(monthPrefix)) continue;
      const list = map.get(key) ?? [];
      list.push(rep);
      map.set(key, list);
    }
    return map;
  }, [reportes, monthPrefix]);

  const totalReportesMes = useMemo(() => {
    let count = 0;
    for (const list of reportesByDay.values()) count += list.length;
    return count;
  }, [reportesByDay]);

  const diasTrabajadosMes = reportesByDay.size;

  // Build calendar cells (Monday-first)
  const cells = useMemo(() => {
    const firstDayOfMonth = new Date(Date.UTC(year, month, 1));
    // getUTCDay(): 0=Sun..6=Sat -> convert to 0=Mon..6=Sun
    const startOffset = (firstDayOfMonth.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    const list: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      list.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      list.push({ day: d, dateKey });
    }
    while (list.length % 7 !== 0) {
      list.push({ day: null, dateKey: null });
    }
    return list;
  }, [year, month]);

  const goPrevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goCurrentMonth = () => {
    setYear(initialYear);
    setMonth(initialMonth);
  };

  const isCurrentMonth = year === initialYear && month === initialMonth;
  const weekCount = Math.max(1, cells.length / 7);

  return (
    <>
      <section
        className={`overflow-hidden rounded-[1.65rem] border border-[#e5e8ef] bg-white shadow-[0_2px_8px_rgba(18,32,56,0.035)] ${
          fitViewport ? "flex h-full min-h-0 flex-col" : ""
        }`}
      >
        <header
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f5] ${
            fitViewport ? "shrink-0 px-4 py-2.5 sm:px-5" : "px-5 py-4 sm:px-7"
          }`}
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8791a1]">
              Comportamiento mensual por turno
            </p>
            <h2 className="mt-0.5 text-base font-semibold tracking-[-0.02em] text-[#172033]">
              {title ?? "Calendario de reportes"} · {MONTH_NAMES[month]} {year}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#eaf0fb] px-3 py-1 text-xs font-medium text-[#003373]">
              {totalReportesMes} {totalReportesMes === 1 ? "turno" : "turnos"} · {diasTrabajadosMes}{" "}
              {diasTrabajadosMes === 1 ? "día" : "días"}
            </span>

            <div className="inline-flex items-center rounded-lg border border-[#e2e6ee] bg-[#f8f9fc] p-0.5">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#344054] transition hover:bg-white hover:text-[#003373]"
              >
                <ChevronLeft size={15} />
              </button>
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={goCurrentMonth}
                  className="px-2 text-[11px] font-semibold text-[#003373] transition hover:underline"
                >
                  Hoy
                </button>
              )}
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#344054] transition hover:bg-white hover:text-[#003373]"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </header>

        <div className={fitViewport ? "flex min-h-0 flex-1 flex-col p-2.5 sm:p-3" : "p-4 sm:p-6"}>
          {/* Weekday headers */}
          <div className={`grid shrink-0 grid-cols-7 gap-1.5 ${fitViewport ? "pb-1" : "pb-2"}`}>
            {WEEKDAYS.map((dayName) => (
              <div
                key={dayName}
                className="text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7b8494]"
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Days grid */}
          <div
            className={`grid grid-cols-7 gap-1.5 ${fitViewport ? "min-h-0 flex-1" : ""}`}
            style={fitViewport ? { gridTemplateRows: `repeat(${weekCount}, minmax(0, 1fr))` } : undefined}
          >
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.dateKey) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className={`rounded-xl bg-[#f9fafc] ${
                      fitViewport ? "min-h-0" : "min-h-[82px] sm:min-h-[96px]"
                    }`}
                  />
                );
              }

              const dayReportes = reportesByDay.get(cell.dateKey) ?? [];
              const dayTurnos = groupReportesByTurno(dayReportes);
              const isToday = cell.dateKey === todayKey;

              return (
                <div
                  key={cell.dateKey}
                  className={`flex flex-col rounded-xl border transition ${
                    fitViewport ? "min-h-0 overflow-hidden p-1" : "min-h-[82px] p-1.5 sm:min-h-[96px] sm:p-2"
                  } ${
                    isToday
                      ? "border-[#009ADD] bg-[#f5fbff] ring-1 ring-[#009ADD]/25"
                      : dayReportes.length > 0
                        ? "border-[#dce4f0] bg-white"
                        : "border-[#edf0f5] bg-[#fcfcfd]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center justify-center rounded-full font-semibold ${
                        fitViewport ? "h-5 w-5 text-[11px]" : "h-6 w-6 text-xs"
                      } ${
                        isToday
                          ? "bg-[#003373] text-white"
                          : dayReportes.length > 0
                            ? "text-[#172033]"
                            : "text-[#98a1b0]"
                      }`}
                    >
                      {cell.day}
                    </span>
                  </div>

                  <div
                    className={`${fitViewport ? "mt-0.5 grid grid-cols-2 gap-0.5" : "mt-1.5 flex flex-1 flex-col gap-1"}`}
                  >
                    {dayTurnos.map((grupo) => (
                      <button
                        key={`${cell.dateKey}-${grupo.turno}`}
                        type="button"
                        onClick={() =>
                          setSelectedTurno({
                            dateKey: cell.dateKey!,
                            turno: grupo.turno,
                            reportes: grupo.reportes,
                          })
                        }
                        title={`${grupo.turno} · ${grupo.reportes.length} ${
                          grupo.reportes.length === 1 ? "reporte" : "reportes"
                        }`}
                        className={`flex w-full items-center justify-between gap-1 rounded-md border text-left font-semibold leading-tight transition ${
                          fitViewport ? "px-1 py-0.5 text-[10px]" : "rounded-lg px-1.5 py-1 text-[11px]"
                        } ${turnoTone(grupo.turno)}`}
                      >
                        <span className="truncate">{grupo.turno}</span>
                        <span className="shrink-0 rounded bg-black/10 px-1 py-0.5 text-[9px] font-bold">
                          {grupo.reportes.length}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {fitViewport ? null : (
            <p className="mt-3 text-xs text-[#7b8494]">
              Haz clic en cualquier turno del calendario para ver todas las actividades realizadas en ese turno.
            </p>
          )}
        </div>
      </section>

      {/* Modal con las actividades del turno seleccionado */}
      {selectedTurno && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081a33]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Actividades del turno ${selectedTurno.turno}`}
          onClick={() => setSelectedTurno(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#e2e7f0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-4 border-b border-[#edf0f5] bg-[#081a33] px-6 py-4 text-white">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9FC2FF]">
                  {formatCalendarDateLong(selectedTurno.dateKey)}
                </p>
                <h3 className="mt-1 truncate text-lg font-semibold tracking-[-0.02em]">
                  {selectedTurno.turno}
                </h3>
                <p className="mt-0.5 text-xs text-white/75">
                  {selectedTurno.reportes.length}{" "}
                  {selectedTurno.reportes.length === 1 ? "reporte" : "reportes"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTurno(null)}
                aria-label="Cerrar detalle del turno"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
              >
                <X size={16} />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              <div className="space-y-5">
                {selectedTurno.reportes.map((reporte) => {
                  const persona = personas[reporte.userId];
                  const personaName = persona?.name ?? reporte.persona;
                  return (
                  <section key={reporte.key}>
                    <div className="mb-3 flex items-center gap-3">
                      <Avatar
                        src={persona?.avatarUrl}
                        alt={personaName}
                        initials={personaName}
                        className="h-10 w-10 bg-[#eaf0fb] text-xs text-[#003373]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#172033]">{personaName}</p>
                        <p className="truncate text-xs text-[#5f6775]">
                          {reporte.puesto} · {reporte.tipo} · {reporte.actividades.length}{" "}
                          {reporte.actividades.length === 1 ? "actividad" : "actividades"}
                        </p>
                      </div>
                    </div>
                    <ul className="space-y-3">
                      {reporte.actividades.map((row, index) => {
                        const href = evidenciaHref(row);
                        const detalle = detalleActividadLabel(row.detalle_actividad);
                        const areaLabel =
                          row.area?.nombre ||
                          row.subcategoria_actividad ||
                          row.categoria_actividad ||
                          "Sin área";

                        return (
                          <li
                            key={row.id}
                            className="rounded-xl border border-[#e7ecf4] bg-[#f8fafd] p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#003373] text-[10px] font-bold text-white">
                                    {index + 1}
                                  </span>
                                  <h4 className="text-sm font-semibold text-[#172033]">
                                    {nombreActividadVisible(row)}
                                  </h4>
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-7 text-xs text-[#5f6775]">
                                  <span className="rounded-md bg-[#EAF0FB] px-2 py-0.5 text-[11px] font-medium text-[#003373]">
                                    {areaLabel}
                                  </span>
                                  {row.tipo_actividad?.nombre && (
                                    <span>{row.tipo_actividad.nombre}</span>
                                  )}
                                </div>
                                {detalle !== "—" && (
                                  <p className="mt-2 pl-7 text-xs leading-relaxed text-[#475467]">
                                    {detalle}
                                  </p>
                                )}
                              </div>

                              {row.file_path ? (
                                <div className="flex shrink-0 items-center gap-3 text-xs font-semibold">
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded-lg bg-[#003373] px-2.5 py-1.5 text-white transition hover:bg-[#0A4A9E]"
                                  >
                                    Ver PDF
                                  </a>
                                  <a
                                    href={`${href}&disposition=attachment`}
                                    className="rounded-lg border border-[#d5dce8] bg-white px-2.5 py-1.5 text-[#344054] transition hover:bg-[#f2f4f7]"
                                  >
                                    Descargar
                                  </a>
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs text-[#8b94a3]">
                                  <FileText size={14} />
                                  Sin evidencia
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
