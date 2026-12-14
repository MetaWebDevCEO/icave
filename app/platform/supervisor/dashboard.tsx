"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock } from "lucide-react";
import {
  AnalyticsFrame,
  AreaTrend,
  BLUE,
  CYAN,
  Donut,
  LoadBars,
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
  entregadas: number;
  pendientes: number;
  vencidas: number;
  avance: number;
  urgentesPendientes: number;
};

type PriorityPoint = { name: string; value: number };
type DailyPoint = { dia: string; creadas: number; entregadas: number };
type MonthlyPoint = { mes: string; total: number; completadas: number };
type Period = "semanal" | "mensual" | "trimestral";

type Props = {
  kpis: Kpis;
  priorityData: PriorityPoint[];
  dailySeries: DailyPoint[];
  monthlySeries: MonthlyPoint[];
  selectedMonth: string;
  diasRestantes: number;
  tareasFaltantes: number;
  totalDays: number;
  loginAlert?: boolean;
  isCurrentMonth?: boolean;
};

function monthNameOf(selectedMonth: string) {
  const [year, month] = selectedMonth.split("-").map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, 1)).toLocaleDateString("es-MX", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function groupDays(series: DailyPoint[], size: number) {
  const buckets: { label: string; creadas: number; entregadas: number }[] = [];
  for (let index = 0; index < series.length; index += size) {
    const slice = series.slice(index, index + size);
    const start = slice[0]?.dia ?? "";
    const end = slice[slice.length - 1]?.dia ?? start;
    buckets.push({
      label: start === end ? start : `${start}–${end}`,
      creadas: slice.reduce((sum, point) => sum + point.creadas, 0),
      entregadas: slice.reduce((sum, point) => sum + point.entregadas, 0),
    });
  }
  return buckets;
}

function MonthlyDeadlineWidget({
  diasRestantes,
  monthName,
  totalDays,
}: {
  diasRestantes: number;
  monthName: string;
  totalDays: number;
}) {
  const [minimized, setMinimized] = useState(false);
  const pct = totalDays > 0 ? Math.min(100, Math.round((diasRestantes / totalDays) * 100)) : 0;
  const size = minimized ? 56 : 72;
  const stroke = minimized ? 6 : 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);
  const accent = diasRestantes <= 5 ? NAVY : diasRestantes <= 15 ? BLUE : CYAN;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-2xl bg-[#003373] p-3 shadow-[0_10px_40px_-12px_rgba(0,51,115,0.6)] ring-1 ring-white/10">
      <button type="button" className="relative shrink-0" style={{ width: size, height: size }} onClick={() => setMinimized((open) => !open)} aria-label="Cierre de mes">
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <span className={`absolute inset-0 flex items-center justify-center font-bold text-white ${minimized ? "text-sm" : "text-xl"}`}>
          {diasRestantes}
        </span>
      </button>
      {minimized ? null : (
        <div className="pr-1 leading-tight">
          <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">Cierre</p>
          <p className="text-sm font-semibold capitalize text-white">{monthName.split(" ")[0]}</p>
        </div>
      )}
    </div>
  );
}

function LoginAlertModal({
  open,
  tareasFaltantes,
  diasRestantes,
  monthName,
  onClose,
}: {
  open: boolean;
  tareasFaltantes: number;
  diasRestantes: number;
  monthName: string;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-[#003373]/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl ring-1 ring-[#dce7f7]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#003373]">Recordatorio de cierre</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#141414]">Actividades pendientes</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#EAF0FB] p-3">
            <p className="text-3xl font-semibold text-[#003373]">{tareasFaltantes}</p>
            <p className="text-[11px] uppercase tracking-wide text-[#0A4A9E]">Sin entregar</p>
          </div>
          <div className="rounded-xl bg-[#f4f5f7] p-3">
            <p className="text-3xl font-semibold text-[#141414]">{diasRestantes}</p>
            <p className="text-[11px] uppercase tracking-wide text-[#5f6775]">Días restantes</p>
          </div>
        </div>
        <p className="mt-5 text-sm text-[#5f6775]">
          Te faltan {tareasFaltantes} {tareasFaltantes === 1 ? "actividad" : "actividades"} y tienes {diasRestantes}{" "}
          {diasRestantes === 1 ? "día" : "días"} para concluirlas antes del cierre de {monthName}.
        </p>
        <button type="button" onClick={onClose} className="mt-6 h-11 w-full rounded-full bg-[#003373] text-sm font-medium text-white hover:bg-[#0A4A9E]">
          Entendido
        </button>
      </div>
    </div>
  );
}

export function SupervisorDashboard({
  kpis,
  priorityData,
  dailySeries,
  monthlySeries,
  selectedMonth,
  diasRestantes,
  tareasFaltantes,
  totalDays,
  loginAlert,
  isCurrentMonth = true,
}: Props) {
  const [period, setPeriod] = useState<Period>("semanal");
  const [showLoginAlert, setShowLoginAlert] = useState(Boolean(loginAlert));
  const monthName = monthNameOf(selectedMonth);

  useEffect(() => {
    if (!loginAlert) return;
    setShowLoginAlert(true);
    document.cookie = "icave_supervisor_login=; path=/; max-age=0";
  }, [loginAlert]);

  const lastMonth = monthlySeries[monthlySeries.length - 2];
  const thisMonth = monthlySeries[monthlySeries.length - 1];
  const delta = thisMonth && lastMonth ? thisMonth.completadas - lastMonth.completadas : 0;
  const avanceShown = useCount(kpis.avance, 0);
  const totalShown = useCount(kpis.total);
  const completadasShown = useCount(kpis.completadas);
  const pendientesShown = useCount(kpis.pendientes);

  const trend = useMemo(() => {
    const today = new Date();
    const currentKey = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
    const limit = currentKey === selectedMonth ? today.getUTCDate() : dailySeries.length;
    const elapsed = dailySeries.filter((point) => Number(point.dia) <= limit);
    if (period === "semanal") {
      return elapsed.slice(-7).map((point) => ({ label: point.dia, creadas: point.creadas, entregadas: point.entregadas }));
    }
    if (period === "mensual") return groupDays(elapsed.length > 0 ? elapsed : dailySeries, 7);
    return monthlySeries.slice(-3).map((point) => ({
      label: point.mes,
      creadas: point.total,
      entregadas: point.completadas,
    }));
  }, [dailySeries, monthlySeries, period, selectedMonth]);

  const rate = (value: number) => (kpis.total > 0 ? (value / kpis.total) * 100 : 0);
  const spark = dailySeries.slice(-7).map((point) => point.creadas);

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
            <span className="mt-1 block font-medium text-[#0A4A9E]">
              {delta >= 0 ? "+" : ""}
              {delta} completadas vs el mes previo
            </span>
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
          <Sparkline values={spark} />
        </article>
        <article className={`${analyticsCard} px-4 py-3`}>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Completadas</p>
          <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{completadasShown}</p>
          <p className="mt-1 text-xs text-slate-400">{kpis.urgentesPendientes} urgentes abiertas</p>
        </article>
        <article className={`${analyticsCard} flex items-center justify-between gap-3 px-4 py-3`}>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Pendientes</p>
            <p className="mt-1 text-3xl font-semibold tracking-[-0.04em] tabular-nums">{pendientesShown}</p>
            <p className="mt-1 text-xs text-slate-400">{kpis.vencidas} vencidas</p>
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#EAF0FB] text-[#003373]">
            <Clock className="h-5 w-5" />
          </span>
        </article>
      </section>

      <section className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-2 lg:overflow-hidden">
        <article className={`${analyticsCard} flex min-h-[240px] flex-col p-4 lg:col-span-8 lg:min-h-0`}>
          <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Tendencia del mes</h2>
              <div className="mt-1 flex gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#003373]" /> {period === "trimestral" ? "Asignadas" : "Creadas"}</span>
                <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#009ADD]" /> {period === "trimestral" ? "Completadas" : "Entregadas"}</span>
              </div>
            </div>
            <PeriodPills value={period} onChange={setPeriod} />
          </div>
          <AreaTrend
            data={trend}
            series={[
              { key: "creadas", name: period === "trimestral" ? "Asignadas" : "Creadas", color: NAVY },
              { key: "entregadas", name: period === "trimestral" ? "Completadas" : "Entregadas", color: CYAN },
            ]}
          />
        </article>

        <article className={`${analyticsCard} flex min-h-[240px] flex-col p-4 lg:col-span-4 lg:min-h-0`}>
          <h2 className="shrink-0 text-sm font-semibold tracking-tight">Metas del mes</h2>
          <p className="shrink-0 text-[11px] text-slate-400">Completadas, entregadas y pendientes</p>
          <Rings
            items={[
              { label: "Completadas", value: kpis.avance, color: NAVY, hint: `${kpis.completadas} cerradas` },
              { label: "Entregadas", value: rate(kpis.entregadas), color: CYAN, hint: `${kpis.entregadas} en revisión` },
              { label: "Pendientes", value: rate(kpis.pendientes), color: BLUE, hint: `${kpis.pendientes} sin cerrar` },
            ]}
          />
        </article>

        <article className={`${analyticsCard} flex min-h-[220px] flex-col p-4 lg:col-span-6 lg:min-h-0`}>
          <h2 className="shrink-0 text-sm font-semibold tracking-tight">Por prioridad</h2>
          <p className="shrink-0 text-[11px] text-slate-400">Asignaciones del mes</p>
          <SolidBars data={priorityData.map((item) => ({ label: item.name, value: item.value }))} />
        </article>

        <article className={`${analyticsCard} flex min-h-[220px] flex-col p-4 lg:col-span-6 lg:min-h-0`}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight">Balance de carga</h2>
            <span className="text-[11px] text-slate-400">Por estado</span>
          </div>
          <LoadBars
            token={`${kpis.total}-${kpis.pendientes}`}
            max={Math.max(kpis.total, 1)}
            items={[
              { label: "Completadas", value: kpis.completadas },
              { label: "Entregadas", value: kpis.entregadas },
              { label: "Pendientes", value: kpis.pendientes },
              { label: "Vencidas", value: kpis.vencidas },
            ]}
          />
        </article>
      </section>

      {isCurrentMonth ? (
        <MonthlyDeadlineWidget diasRestantes={diasRestantes} monthName={monthName} totalDays={totalDays} />
      ) : null}
      <LoginAlertModal
        open={showLoginAlert}
        tareasFaltantes={tareasFaltantes}
        diasRestantes={diasRestantes}
        monthName={monthName}
        onClose={() => setShowLoginAlert(false)}
      />
    </AnalyticsFrame>
  );
}
