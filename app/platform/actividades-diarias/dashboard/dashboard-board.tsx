"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, FileCheck } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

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

type Period = "semanal" | "mensual" | "trimestral";

type Point = { label: string; actividades: number; evidencia: number; pendientes: number };
type Stack = { label: string; hecho: number; pendiente: number; total: number };

const chartConfig = {
  actividades: { label: "Actividades", color: "#003373" },
  evidencia: { label: "Con evidencia", color: "#009ADD" },
  pendientes: { label: "Pendientes", color: "#9FC2FF" },
  hecho: { label: "Con evidencia", color: "#003373" },
  pendiente: { label: "Sin evidencia", color: "#dce7f7" },
} satisfies ChartConfig;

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

function monthName(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("es-MX", { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)))
    .replace(".", "");
}

function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "•";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

function sliceOf(items: BoardItem[], start: string, end: string, label: string): Point {
  const rows = items.filter((item) => item.fecha >= start && item.fecha <= end);
  const evidencia = rows.filter((item) => item.evidencia).length;
  return { label, actividades: rows.length, evidencia, pendientes: rows.length - evidencia };
}

function trendFor(items: BoardItem[], end: string, period: Period): Point[] {
  if (period === "semanal") {
    return Array.from({ length: 7 }, (_, index) => {
      const key = addDays(end, index - 6);
      return sliceOf(items, key, key, weekday(key));
    });
  }
  if (period === "mensual") {
    return Array.from({ length: 4 }, (_, index) => {
      const bucketEnd = addDays(end, -(3 - index) * 7);
      const bucketStart = addDays(bucketEnd, -6);
      return sliceOf(items, bucketStart, bucketEnd, `${bucketStart.slice(8)}–${bucketEnd.slice(8)}`);
    });
  }
  return Array.from({ length: 3 }, (_, index) => {
    const bucketEnd = addDays(end, -(2 - index) * 30);
    const bucketStart = addDays(bucketEnd, -29);
    return sliceOf(items, bucketStart, bucketEnd, monthName(bucketEnd));
  });
}

function grouped(items: BoardItem[], key: "area" | "turno" | "tipo" | "persona"): Stack[] {
  const counts = new Map<string, Stack>();
  for (const item of items) {
    const label = item[key] || "Sin dato";
    const current = counts.get(label) ?? { label, hecho: 0, pendiente: 0, total: 0 };
    if (item.evidencia) current.hecho += 1;
    else current.pendiente += 1;
    current.total += 1;
    counts.set(label, current);
  }
  return Array.from(counts.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, "es"));
}

function capStacks(items: Stack[], limit: number) {
  if (items.length <= limit) return items;
  const head = items.slice(0, limit - 1);
  const rest = items.slice(limit - 1);
  return [
    ...head,
    {
      label: "Otras",
      hecho: rest.reduce((sum, item) => sum + item.hecho, 0),
      pendiente: rest.reduce((sum, item) => sum + item.pendiente, 0),
      total: rest.reduce((sum, item) => sum + item.total, 0),
    },
  ];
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

function Rings({
  items,
}: {
  items: { label: string; value: number; color: string; hint: string }[];
}) {
  const ready = useReveal(items.map((item) => item.value).join("-"));
  const radii = [46, 34, 22];
  return (
    <div className="flex min-h-0 flex-1 items-center gap-3">
      <svg viewBox="0 0 120 120" className="h-full max-h-full w-auto max-w-[46%]">
        {items.map((item, index) => {
          const radius = radii[index] ?? 22;
          const length = 2 * Math.PI * radius;
          const dash = ready ? (Math.min(100, item.value) / 100) * length : 0;
          return (
            <g key={item.label}>
              <circle cx="60" cy="60" r={radius} fill="none" stroke="#EAF0FB" strokeWidth="9" />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${length}`}
                transform="rotate(-90 60 60)"
                className="transition-[stroke-dasharray] duration-700 ease-out"
                style={{ transitionDelay: `${index * 90}ms` }}
              />
            </g>
          );
        })}
      </svg>
      <ul className="min-w-0 flex-1 space-y-2">
        {items.map((item) => (
          <li key={item.label} className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="text-xs font-semibold tabular-nums text-slate-950 dark:text-zinc-50">
                {Math.round(item.value)}%
              </span>
            </div>
            <p className="truncate pl-3.5 text-[11px] text-slate-400">{item.hint}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl bg-[#003373] px-3 py-2 text-white shadow-xl">
      <p className="text-[11px] capitalize text-white/60">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="mt-1 flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="font-semibold tabular-nums">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

export function DashboardBoard({
  esRevisor,
  fechaLabel,
  selectedKey,
  isToday,
  userLabel,
  items,
}: {
  esRevisor: boolean;
  fechaLabel: string;
  selectedKey: string;
  isToday: boolean;
  userLabel: string;
  items: BoardItem[];
}) {
  const [period, setPeriod] = useState<Period>("semanal");
  const [turno, setTurno] = useState("");
  const [noticesOpen, setNoticesOpen] = useState(false);

  const turnos = useMemo(
    () =>
      Array.from(new Set(items.filter((item) => item.fecha === selectedKey).map((item) => item.turno))).sort((a, b) =>
        a.localeCompare(b, "es"),
      ),
    [items, selectedKey],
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
    const people = grouped(day, "persona");
    const tipos = grouped(day, "tipo");
    const turnosDia = grouped(day, "turno");
    const loadSource = people.length > 1 ? people : tipos;
    const usualAreas = new Set(scoped.map((item) => item.area)).size;
    const covered = new Set(day.filter((item) => item.evidencia).map((item) => item.area)).size;
    const turnosConArchivo = turnosDia.filter((item) => item.hecho > 0).length;
    const delta = Math.round(rate - previousRate);
    return {
      total,
      evidencia,
      rate,
      delta,
      previousTotal: previous.length,
      areas: areas.length,
      areaNames: areas.map((item) => item.label),
      spark: trendFor(scoped, selectedKey, "semanal").map((point) => point.actividades),
      trend: trendFor(scoped, selectedKey, period),
      rings: [
        { label: "Tareas", value: rate, color: "#003373", hint: "Con evidencia" },
        {
          label: "Hitos",
          value: usualAreas > 0 ? (covered / usualAreas) * 100 : 0,
          color: "#009ADD",
          hint: `${covered} áreas cerradas`,
        },
        {
          label: "Revisiones",
          value: turnosDia.length > 0 ? (turnosConArchivo / turnosDia.length) * 100 : 0,
          color: "#0A4A9E",
          hint: `${turnosConArchivo} de ${turnosDia.length} turnos`,
        },
      ],
      stacks: capStacks(areas, 4),
      load: capStacks(loadSource, 6),
      loadLabel: people.length > 1 ? "Por persona" : "Por tipo",
      pendientes: day.filter((item) => !item.evidencia),
    };
  }, [items, period, selectedKey, turno]);

  const readyBars = useReveal(`${turno}-${view.total}`);
  const rateShown = useCount(view.rate, 1);
  const totalShown = useCount(view.total);
  const areasShown = useCount(view.areas);
  const evidenciaShown = useCount(view.evidencia);
  const velocityDelta = view.total - view.previousTotal;

  return (
    <div className="-m-4 flex h-auto min-h-dvh flex-col gap-3 overflow-x-hidden bg-[#f4f5f7] p-3 text-[#141414] lg:h-dvh lg:min-h-0 lg:p-4 dark:bg-zinc-950 dark:text-zinc-50">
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

      <section className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-2 lg:overflow-hidden">
        <article className={`${CARD} flex min-h-[240px] flex-col p-4 lg:col-span-8 lg:min-h-0`}>
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Tendencia del reporte</h2>
              <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#003373]" /> Actividades</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#009ADD]" /> Con evidencia</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#9FC2FF]" /> Pendientes</span>
              </div>
            </div>
            <div className="flex rounded-full bg-slate-100 p-0.5 text-xs font-medium dark:bg-zinc-900">
              {(
                [
                  ["semanal", "Semanal"],
                  ["mensual", "Mensual"],
                  ["trimestral", "Trimestral"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPeriod(id)}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    period === id ? "bg-white text-[#003373] shadow-sm dark:bg-zinc-800 dark:text-zinc-50" : "text-slate-500"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <ChartContainer config={chartConfig} className="aspect-auto min-h-0 w-full flex-1">
            <AreaChart data={view.trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="fill-actividades" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#003373" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="#003373" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="fill-evidencia" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#009ADD" stopOpacity={0.34} />
                  <stop offset="100%" stopColor="#009ADD" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="fill-pendientes" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#9FC2FF" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#9FC2FF" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="4 4" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <YAxis width={28} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <Tooltip content={<TrendTooltip />} cursor={{ stroke: "#9FC2FF", strokeDasharray: "4 4" }} />
              <Area type="monotone" name="Actividades" dataKey="actividades" stroke="#003373" fill="url(#fill-actividades)" strokeWidth={2.4} animationDuration={900} />
              <Area type="monotone" name="Con evidencia" dataKey="evidencia" stroke="#009ADD" fill="url(#fill-evidencia)" strokeWidth={2.4} animationDuration={1000} />
              <Area type="monotone" name="Pendientes" dataKey="pendientes" stroke="#9FC2FF" fill="url(#fill-pendientes)" strokeWidth={2.4} animationDuration={1100} />
            </AreaChart>
          </ChartContainer>
        </article>

        <article className={`${CARD} flex min-h-[240px] flex-col p-4 lg:col-span-4 lg:min-h-0`}>
          <h2 className="shrink-0 text-sm font-semibold tracking-tight">Metas del día</h2>
          <p className="shrink-0 text-[11px] text-slate-400">Anillos de tareas, hitos y revisiones</p>
          <Rings items={view.rings} />
        </article>

        <article className={`${CARD} flex min-h-[220px] flex-col p-4 lg:col-span-6 lg:min-h-0`}>
          <h2 className="shrink-0 text-sm font-semibold tracking-tight">Actividad vs. pendientes</h2>
          <p className="shrink-0 text-[11px] text-slate-400">Por área del reporte</p>
          {view.stacks.length === 0 ? (
            <p className="m-auto text-sm text-slate-400">Sin áreas en este filtro.</p>
          ) : (
            <ChartContainer config={chartConfig} className="aspect-auto min-h-0 w-full flex-1">
              <BarChart data={view.stacks} margin={{ top: 12, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  tickFormatter={(value: string) => (value.length > 10 ? `${value.slice(0, 9)}…` : value)}
                />
                <Tooltip content={<TrendTooltip />} cursor={{ fill: "rgba(0,51,115,0.06)" }} />
                <Bar dataKey="hecho" name="Con evidencia" stackId="a" fill="#003373" radius={[0, 0, 0, 0]} animationDuration={800} />
                <Bar dataKey="pendiente" name="Sin evidencia" stackId="a" fill="#dce7f7" radius={[6, 6, 0, 0]} animationDuration={900} />
              </BarChart>
            </ChartContainer>
          )}
        </article>

        <article className={`${CARD} flex min-h-[220px] flex-col p-4 lg:col-span-6 lg:min-h-0`}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight">Balance de carga</h2>
            <span className="text-[11px] text-slate-400">{view.loadLabel}</span>
          </div>
          <ul className="mt-3 flex min-h-0 flex-1 flex-col justify-center gap-3">
            {view.load.length === 0 ? (
              <li className="text-sm text-slate-400">Sin carga en este filtro.</li>
            ) : (
              view.load.map((item, index) => {
                const max = view.load[0]?.total || 1;
                const width = Math.max(8, Math.round((item.total / max) * 100));
                return (
                  <li key={item.label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_1.5rem] items-center gap-2">
                    <span className="truncate text-[11px] font-medium text-slate-600 dark:text-zinc-300">{item.label}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-[#EAF0FB] dark:bg-zinc-800">
                      <span
                        className="block h-full rounded-full bg-gradient-to-r from-[#003373] to-[#009ADD] transition-[width] duration-700 ease-out"
                        style={{ width: readyBars ? `${width}%` : "0%", transitionDelay: `${index * 70}ms` }}
                      />
                    </span>
                    <span className="text-right text-[11px] font-semibold tabular-nums text-[#003373]">{item.total}</span>
                  </li>
                );
              })
            )}
          </ul>
        </article>
      </section>
    </div>
  );
}
