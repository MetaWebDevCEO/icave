"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  AnalyticsFrame,
  AreaTrend,
  BLUE,
  CYAN,
  Donut,
  LoadBars,
  MIST,
  NAVY,
  MonthSwitcher,
  PeriodPills,
  Rings,
  SolidBars,
  Sparkline,
  analyticsCard,
  useCount,
} from "@/components/ui/icave-analytics";

type Kpis = {
  total: number;
  completadas: number;
  enCurso: number;
  pendientes: number;
  vencidas: number;
  avance: number;
};

type SupervisorCumplimiento = {
  email: string;
  label: string;
  total: number;
  completadas: number;
  avance: number;
  avatarUrl?: string | null;
};

type DailyPoint = {
  dia: string;
  creadas: number;
  entregadas: number;
  completadas: number;
  total: number;
};

type ImpactoAlto = {
  total: number;
  urgente: number;
  medio: number;
  noUrgente: number;
};

type Props = {
  kpis: Kpis;
  cumplimientoSupervisores: SupervisorCumplimiento[];
  dailySeries: DailyPoint[];
  impactoAlto: ImpactoAlto;
  selectedMonth: string;
  isCurrentMonth?: boolean;
};

type Period = "semanal" | "mensual" | "trimestral";

function monthNameOf(selectedMonth: string) {
  const [year, month] = selectedMonth.split("-").map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, 1)).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function groupDays(series: DailyPoint[], size: number) {
  const buckets: { label: string; creadas: number; entregadas: number; completadas: number }[] = [];
  for (let index = 0; index < series.length; index += size) {
    const slice = series.slice(index, index + size);
    const start = slice[0]?.dia ?? "";
    const end = slice[slice.length - 1]?.dia ?? start;
    buckets.push({
      label: start === end ? start : `${start}–${end}`,
      creadas: slice.reduce((sum, point) => sum + point.creadas, 0),
      entregadas: slice.reduce((sum, point) => sum + point.entregadas, 0),
      completadas: slice.reduce((sum, point) => sum + point.completadas, 0),
    });
  }
  return buckets;
}

export function RevisorDashboard({
  kpis,
  cumplimientoSupervisores,
  dailySeries,
  impactoAlto,
  selectedMonth,
  isCurrentMonth = true,
}: Props) {
  const [period, setPeriod] = useState<Period>("semanal");
  const monthName = monthNameOf(selectedMonth);
  const avanceShown = useCount(kpis.avance);
  const totalShown = useCount(kpis.total);
  const teamShown = useCount(cumplimientoSupervisores.length);
  const vencidasShown = useCount(kpis.vencidas);

  const trend = useMemo(() => {
    const today = new Date();
    const currentKey = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
    const limit = currentKey === selectedMonth ? today.getUTCDate() : dailySeries.length;
    const elapsed = dailySeries.filter((point) => Number(point.dia) <= limit);
    const source = elapsed.length > 0 ? elapsed : dailySeries;
    if (period === "semanal") {
      return source.slice(-7).map((point) => ({
        label: point.dia,
        creadas: point.creadas,
        entregadas: point.entregadas,
        completadas: point.completadas,
      }));
    }
    if (period === "mensual") return groupDays(source, 7);
    return groupDays(source, Math.max(1, Math.ceil(source.length / 3)));
  }, [dailySeries, period, selectedMonth]);

  const rate = (value: number) => (kpis.total > 0 ? (value / kpis.total) * 100 : 0);
  const avatarPeople = cumplimientoSupervisores.slice(0, 4);
  const PAGE_SIZE = 5;
  const totalPages = Math.max(1, Math.ceil(cumplimientoSupervisores.length / PAGE_SIZE));
  const [loadPage, setLoadPage] = useState(0);
  useEffect(() => {
    setLoadPage(0);
  }, [selectedMonth, cumplimientoSupervisores.length]);
  const page = Math.min(loadPage, totalPages - 1);
  const people = cumplimientoSupervisores.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const rangeStart = cumplimientoSupervisores.length === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE + PAGE_SIZE, cumplimientoSupervisores.length);

  return (
    <AnalyticsFrame>
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-3 pl-12 md:pl-0">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Actividades programadas</p>
          <h1 className="truncate text-lg font-semibold capitalize tracking-[-0.03em]">{monthName}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <MonthSwitcher selectedMonth={selectedMonth} />
          <p className="text-right text-xs text-[#5f6775]">
            {isCurrentMonth ? "Mes actual" : "Mes anterior"}
            <span className="mt-1 block font-medium text-[#0A4A9E]">{kpis.enCurso} en curso</span>
          </p>
        </div>
      </header>

      <section className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <article className={`${analyticsCard} flex items-center justify-between gap-3 px-4 py-3`}>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Avance</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{avanceShown}%</p>
            <p className="mt-1 text-xs font-medium text-[#0A4A9E]">{kpis.completadas} de {kpis.total}</p>
          </div>
          <Donut value={kpis.avance} />
        </article>
        <article className={`${analyticsCard} flex items-center justify-between gap-3 px-4 py-3`}>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Asignadas</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{totalShown}</p>
            <p className="mt-1 text-xs text-slate-400">Del mes</p>
          </div>
          <Sparkline values={dailySeries.slice(-7).map((point) => point.creadas)} />
        </article>
        <article className={`${analyticsCard} flex items-center justify-between gap-3 px-4 py-3`}>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Supervisores</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{teamShown}</p>
            <p className="mt-1 truncate text-xs text-slate-400">{avatarPeople[0]?.label ?? "Sin equipo"}</p>
          </div>
          <div className="flex shrink-0 -space-x-2">
            {(avatarPeople.length > 0
              ? avatarPeople
              : [{ label: "—", email: "empty", avatarUrl: null as string | null }]
            ).map((person) => (
              <Avatar
                key={person.email}
                src={person.avatarUrl}
                alt={person.label}
                initials={person.label}
                className="h-8 w-8 text-[10px] ring-2 ring-white dark:ring-zinc-950"
              />
            ))}
          </div>
        </article>
        <article className={`${analyticsCard} flex items-center justify-between gap-3 px-4 py-3`}>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Vencidas</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{vencidasShown}</p>
            <p className="mt-1 text-xs text-slate-400">{kpis.pendientes} pendientes</p>
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#EAF0FB] text-[#003373]">
            <AlertTriangle className="h-5 w-5" />
          </span>
        </article>
      </section>

      <section className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-2 lg:overflow-hidden">
        <article className={`${analyticsCard} flex min-h-[240px] flex-col p-4 lg:col-span-8 lg:min-h-0`}>
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Tendencia del mes</h2>
              <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#003373]" /> Creadas</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#009ADD]" /> Entregadas</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#9FC2FF]" /> Completadas</span>
              </div>
            </div>
            <PeriodPills value={period} onChange={setPeriod} />
          </div>
          <AreaTrend
            data={trend}
            series={[
              { key: "creadas", name: "Creadas", color: NAVY },
              { key: "entregadas", name: "Entregadas", color: CYAN },
              { key: "completadas", name: "Completadas", color: MIST },
            ]}
          />
        </article>

        <article className={`${analyticsCard} flex min-h-[240px] flex-col p-4 lg:col-span-4 lg:min-h-0`}>
          <h2 className="shrink-0 text-sm font-semibold tracking-tight">Metas del mes</h2>
          <p className="shrink-0 text-[11px] text-slate-400">Completadas, en curso y pendientes</p>
          <Rings
            items={[
              { label: "Completadas", value: kpis.avance, color: NAVY, hint: `${kpis.completadas} cerradas` },
              { label: "En curso", value: rate(kpis.enCurso), color: CYAN, hint: `${kpis.enCurso} activas` },
              { label: "Pendientes", value: rate(kpis.pendientes), color: BLUE, hint: `${kpis.pendientes} sin cerrar` },
            ]}
          />
        </article>

        <article className={`${analyticsCard} flex min-h-[220px] flex-col p-4 lg:col-span-6 lg:min-h-0`}>
          <h2 className="shrink-0 text-sm font-semibold tracking-tight">Impacto</h2>
          <p className="shrink-0 text-[11px] text-slate-400">{impactoAlto.total} asignaciones por prioridad</p>
          <SolidBars
            data={[
              { label: "Urgente", value: impactoAlto.urgente },
              { label: "Medio", value: impactoAlto.medio },
              { label: "No urgente", value: impactoAlto.noUrgente },
            ]}
          />
        </article>

        <article className={`${analyticsCard} flex min-h-[220px] flex-col p-4 lg:col-span-6 lg:min-h-0`}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold tracking-tight">Balance de carga</h2>
              <p className="text-[11px] text-slate-400">
                {cumplimientoSupervisores.length === 0
                  ? "Sin supervisores"
                  : `${rangeStart}–${rangeEnd} de ${cumplimientoSupervisores.length}`}
              </p>
            </div>
            {totalPages > 1 ? (
              <div className="flex shrink-0 items-center gap-1 rounded-full border border-slate-200/60 bg-[#f4f5f7] p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  aria-label="Supervisores anteriores"
                  disabled={page <= 0}
                  onClick={() => setLoadPage((current) => Math.max(0, current - 1))}
                  className="grid h-7 w-7 place-items-center rounded-full text-[#003373] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-zinc-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[2.5rem] text-center text-[11px] font-semibold tabular-nums text-[#003373]">
                  {page + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  aria-label="Siguientes supervisores"
                  disabled={page >= totalPages - 1}
                  onClick={() => setLoadPage((current) => Math.min(totalPages - 1, current + 1))}
                  className="grid h-7 w-7 place-items-center rounded-full text-[#003373] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-zinc-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">Cumplimiento</span>
            )}
          </div>
          <LoadBars
            token={`${page}-${people.map((person) => `${person.email}:${person.avance}`).join("-")}`}
            max={100}
            items={people.map((person) => ({
              label: person.label,
              value: person.avance,
              avatarUrl: person.avatarUrl ?? null,
            }))}
          />
        </article>
      </section>
    </AnalyticsFrame>
  );
}
