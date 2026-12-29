"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, FileCheck } from "lucide-react";
import { SupervisorTurnoCalendar } from "@/app/platform/actividades-diarias/supervisores/[id]/turno-calendar";
import type { CalendarioPersona } from "@/app/platform/actividades-diarias/calendario/personas";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";

export type BoardItem = {
  id: string;
  title: string;
  area: string;
  turno: string;
  tipo: string;
  persona: string;
  evidencia: boolean;
  fecha: string;
};

const CARD =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)] dark:border-zinc-800 dark:bg-zinc-950";

function useCount(target: number, digits = 0) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 700);
      const eased = 1 - (1 - progress) ** 3;
      const next = target * eased;
      setValue(digits ? Number(next.toFixed(digits)) : Math.round(next));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, digits]);
  return value;
}

function useReveal(token: string) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [token]);
  return ready;
}

function addDays(key: string, delta: number) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function weekday(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { weekday: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)))
    .replace(".", "");
}

function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "•";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

function sliceOf(items: BoardItem[], start: string, end: string, label: string) {
  const rows = items.filter((item) => item.fecha >= start && item.fecha <= end);
  return { label, actividades: rows.length };
}

function trendFor(items: BoardItem[], end: string) {
  return Array.from({ length: 7 }, (_, index) => {
    const key = addDays(end, index - 6);
    return sliceOf(items, key, key, weekday(key));
  });
}

function grouped(items: BoardItem[], key: "area" | "turno" | "tipo" | "persona") {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = item[key] || "Sin dato";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, total]) => ({ label, total }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "es"));
}

function Donut({ value }: { value: number }) {
  const ready = useReveal(String(value));
  const radius = 16;
  const length = 2 * Math.PI * radius;
  const dash = ready ? (Math.min(100, Math.max(0, value)) / 100) * length : 0;
  return (
    <svg viewBox="0 0 44 44" className="h-14 w-14 shrink-0">
      <defs>
        <linearGradient id="kpi-donut" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#003373" />
          <stop offset="100%" stopColor="#009ADD" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="22" r={radius} fill="none" stroke="#EAF0FB" strokeWidth="5" />
      <circle
        cx="22"
        cy="22"
        r={radius}
        fill="none"
        stroke="url(#kpi-donut)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${length}`}
        transform="rotate(-90 22 22)"
        className="transition-[stroke-dasharray] duration-700 ease-out"
      />
    </svg>
  );
}

function Sparkline({ values }: { values: number[] }) {
  const width = 96;
  const height = 36;
  const series = values.length > 0 ? values : [0];
  const max = Math.max(...series, 1);
  const step = series.length > 1 ? width / (series.length - 1) : 0;
  const coords = series.map((value, index) => {
    const x = series.length === 1 ? width / 2 : index * step;
    const y = height - 4 - (value / max) * (height - 10);
    return `${x},${y}`;
  });
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-9 w-24 shrink-0">
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#009ADD" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#009ADD" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${coords.join(" ")} ${width},${height}`} fill="url(#spark-fill)" />
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke="#003373"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function rowTurno(row: ActividadDiariaRow) {
  return row.turno?.nombre?.trim() || "Sin turno";
}

export function DashboardBoard({
  esRevisor,
  fechaLabel,
  selectedKey,
  todayKey,
  isToday,
  userLabel,
  items,
  rows,
  personas,
}: {
  esRevisor: boolean;
  fechaLabel: string;
  selectedKey: string;
  todayKey: string;
  isToday: boolean;
  userLabel: string;
  items: BoardItem[];
  rows: ActividadDiariaRow[];
  personas: Record<string, CalendarioPersona>;
}) {
  const [turno, setTurno] = useState("");
  const [noticesOpen, setNoticesOpen] = useState(false);

  const turnos = useMemo(
    () =>
      Array.from(new Set(items.filter((item) => item.fecha === selectedKey).map((item) => item.turno))).sort((a, b) =>
        a.localeCompare(b, "es"),
      ),
    [items, selectedKey],
  );

  const calendarRows = useMemo(
    () => (turno ? rows.filter((row) => rowTurno(row) === turno) : rows),
    [rows, turno],
  );

  const view = useMemo(() => {
    const scoped = turno ? items.filter((item) => item.turno === turno) : items;
    const day = scoped.filter((item) => item.fecha === selectedKey);
    const previousKey = Array.from(new Set(scoped.map((item) => item.fecha)))
      .filter((key) => key < selectedKey)
      .sort((a, b) => b.localeCompare(a))[0];
    const previous = previousKey ? scoped.filter((item) => item.fecha === previousKey) : [];
    const total = day.length;
    const evidencia = day.filter((item) => item.evidencia).length;
    const rate = total > 0 ? (evidencia / total) * 100 : 0;
    const previousRate = previous.length > 0 ? (previous.filter((item) => item.evidencia).length / previous.length) * 100 : 0;
    const areas = grouped(day, "area");
    const delta = Math.round(rate - previousRate);
    return {
      total,
      evidencia,
      rate,
      delta,
      previousTotal: previous.length,
      areas: areas.length,
      areaNames: areas.map((item) => item.label),
      spark: trendFor(scoped, selectedKey).map((point) => point.actividades),
      pendientes: day.filter((item) => !item.evidencia),
    };
  }, [items, selectedKey, turno]);

  const rateShown = useCount(view.rate, 1);
  const totalShown = useCount(view.total);
  const areasShown = useCount(view.areas);
  const evidenciaShown = useCount(view.evidencia);
  const velocityDelta = view.total - view.previousTotal;
  const [yearStr, monthStr] = todayKey.split("-");

  return (
    <div className="-m-4 flex h-auto min-h-dvh flex-col gap-3 overflow-x-hidden bg-[#f4f5f7] p-3 text-[#141414] lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:p-4 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="flex shrink-0 items-center gap-2 pl-12 md:gap-3 md:pl-0">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Analíticas</p>
          <h1 className="truncate text-lg font-semibold tracking-[-0.03em] capitalize">{fechaLabel}</h1>
        </div>
        <span className="ml-auto hidden shrink-0 rounded-full border border-slate-200/60 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 lg:ml-auto lg:inline dark:border-zinc-800 dark:bg-zinc-950">
          {isToday ? "Hoy" : "Último reporte"}
        </span>
        <select
          value={turno}
          onChange={(event) => setTurno(event.target.value)}
          className="ml-auto h-9 max-w-[9.5rem] shrink-0 rounded-full border border-slate-200/60 bg-white px-3 text-xs font-medium text-slate-700 outline-none lg:ml-0 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
          aria-label="Turno del reporte"
        >
          <option value="">{esRevisor ? "Todos los turnos" : "Mi reporte"}</option>
          {turnos.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <div className="relative">
          <button
            type="button"
            aria-label="Pendientes de evidencia"
            onClick={() => setNoticesOpen((open) => !open)}
            className="relative grid h-9 w-9 place-items-center rounded-full border border-slate-200/60 bg-white text-slate-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <Bell className="h-4 w-4" />
            {view.pendientes.length > 0 ? (
              <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#003373] px-1 text-[10px] font-semibold text-white">
                {view.pendientes.length}
              </span>
            ) : null}
          </button>
          {noticesOpen ? (
            <div className={`${CARD} absolute right-0 z-20 mt-2 w-64 p-3`}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Sin evidencia</p>
              {view.pendientes.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">El reporte de este filtro está completo.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {view.pendientes.slice(0, 5).map((item) => (
                    <li key={item.id} className="truncate text-sm text-slate-700 dark:text-zinc-200">
                      {item.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#003373] text-xs font-semibold text-white">
          {initials(userLabel.split("@")[0] ?? userLabel)}
        </span>
      </header>

      <section className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <article className={`${CARD} flex items-center justify-between gap-3 px-4 py-3`}>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Tasa de completado</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{rateShown.toFixed(1)}%</p>
            <p className={`mt-1 text-xs font-medium ${view.delta >= 0 ? "text-[#0A4A9E]" : "text-[#5f6775]"}`}>
              {view.delta >= 0 ? "▲" : "▼"} {Math.abs(view.delta)} pts vs el anterior
            </p>
          </div>
          <Donut value={view.rate} />
        </article>

        <article className={`${CARD} flex items-center justify-between gap-3 px-4 py-3`}>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Velocidad del día</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">
              {totalShown}
              <span className="ml-1 text-sm font-medium text-slate-400">pts</span>
            </p>
            <p className={`mt-1 text-xs font-medium ${velocityDelta >= 0 ? "text-[#0A4A9E]" : "text-[#5f6775]"}`}>
              {velocityDelta >= 0 ? "+" : ""}
              {velocityDelta} actividades
            </p>
          </div>
          <Sparkline values={view.spark} />
        </article>

        <article className={`${CARD} flex items-center justify-between gap-3 px-4 py-3`}>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Áreas activas</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{areasShown}</p>
            <p className="mt-1 truncate text-xs text-slate-400">{view.areaNames.slice(0, 2).join(" · ") || "Sin áreas"}</p>
          </div>
          <div className="flex shrink-0 -space-x-2">
            {(view.areaNames.length > 0 ? view.areaNames : ["—"]).slice(0, 4).map((name, index) => (
              <span
                key={name}
                className="grid h-8 w-8 place-items-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white dark:ring-zinc-950"
                style={{ backgroundColor: ["#003373", "#0A4A9E", "#009ADD", "#023674"][index] ?? "#003373" }}
              >
                {initials(name)}
              </span>
            ))}
          </div>
        </article>

        <article className={`${CARD} flex items-center justify-between gap-3 px-4 py-3`}>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Con evidencia</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{evidenciaShown}</p>
            <p className="mt-1 text-xs text-slate-400">{view.total > 0 ? `${Math.round(view.rate)}% del día` : "Sin archivos"}</p>
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#EAF0FB] text-[#003373]">
            <FileCheck className="h-5 w-5" />
          </span>
        </article>
      </section>

      <section className="min-h-[420px] flex-1 lg:min-h-0">
        <SupervisorTurnoCalendar
          rows={calendarRows}
          initialYear={Number(yearStr)}
          initialMonth={Number(monthStr) - 1}
          todayKey={todayKey}
          personas={personas}
          title="Calendario de reportes diarios"
          fitViewport
        />
      </section>
    </div>
  );
}
