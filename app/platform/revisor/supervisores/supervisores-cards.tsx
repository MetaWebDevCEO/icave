"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { MonthSwitcher } from "@/components/ui/icave-analytics";

export type SupervisorCardData = {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  stats: {
    completadas: number;
    entregadas: number;
    pendientes: number;
  };
};

export type MonthOption = { value: string; label: string };

type Props = {
  supervisores: SupervisorCardData[];
  monthValue: string;
  monthOptions: MonthOption[];
};

export function supervisorDetailHref(
  s: Pick<SupervisorCardData, "id" | "email">,
  monthValue: string
) {
  const key = s.id || s.email || "";
  return `/platform/revisor/supervisores/${encodeURIComponent(key)}?month=${encodeURIComponent(monthValue)}`;
}

export function MonthFilter({ value }: { value: string; options?: MonthOption[] }) {
  return <MonthSwitcher selectedMonth={value} />;
}

function totalAsignaciones(stats: SupervisorCardData["stats"]) {
  return stats.completadas + stats.entregadas + stats.pendientes;
}

function avancePorcentaje(stats: SupervisorCardData["stats"]) {
  const total = totalAsignaciones(stats);
  if (total <= 0) return 0;
  return Math.round((stats.completadas / total) * 100);
}

function StatCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-[#f7f9fc] px-2.5 py-2 text-center dark:bg-zinc-900">
      <p className="text-lg font-semibold tabular-nums leading-none" style={{ color: accent }}>
        {value}
      </p>
      <p className="mt-1 truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
        {label}
      </p>
    </div>
  );
}

function SupervisorCard({ s, href }: { s: SupervisorCardData; href: string }) {
  const total = totalAsignaciones(s.stats);
  const avance = avancePorcentaje(s.stats);
  const entregadasPct = total > 0 ? Math.round((s.stats.entregadas / total) * 100) : 0;
  const completadasPct = total > 0 ? Math.round((s.stats.completadas / total) * 100) : 0;

  return (
    <Link
      href={href}
      aria-label={`Ver las tareas asignadas de ${s.displayName}`}
      className="group flex flex-col gap-4 rounded-2xl border border-slate-200/60 bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.04)] transition-all hover:-translate-y-0.5 hover:border-[#9FC2FF]/70 hover:shadow-[0_14px_34px_rgba(0,51,115,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003373]/30"
    >
      <div className="flex items-start gap-3">
        <Avatar
          src={s.avatarUrl}
          alt={s.displayName}
          initials={s.displayName || (s.email ?? undefined)}
          className="h-12 w-12 text-sm ring-2 ring-[#EAF0FB]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-sm font-semibold tracking-tight text-[#141414]">
              {s.displayName}
            </h3>
            <span className="shrink-0 rounded-full bg-[#EAF0FB] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#003373]">
              {avance}%
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-[#5f6775]">
            {s.email ?? "Sin correo registrado"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {total} {total === 1 ? "asignación" : "asignaciones"} este mes
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold uppercase tracking-[0.12em] text-slate-400">Avance</span>
          <span className="font-semibold text-[#003373]">{s.stats.completadas}/{total}</span>
        </div>
        <div className="flex h-2 overflow-hidden rounded-full bg-[#EAF0FB]">
          {completadasPct > 0 ? (
            <span className="h-full bg-[#003373]" style={{ width: `${completadasPct}%` }} />
          ) : null}
          {entregadasPct > 0 ? (
            <span className="h-full bg-[#009ADD]" style={{ width: `${entregadasPct}%` }} />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <i className="h-1.5 w-1.5 rounded-full bg-[#003373]" /> Completadas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="h-1.5 w-1.5 rounded-full bg-[#009ADD]" /> Entregadas
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <StatCell label="Hechas" value={s.stats.completadas} accent="#003373" />
        <StatCell label="Entregadas" value={s.stats.entregadas} accent="#009ADD" />
        <StatCell label="Pendientes" value={s.stats.pendientes} accent="#5f6775" />
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] font-semibold text-[#003373]">
        <span>Ver tareas del mes</span>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-[#EAF0FB] transition-transform group-hover:translate-x-0.5">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </span>
      </div>
    </Link>
  );
}

export function SupervisoresCards({ supervisores, monthValue }: Props) {
  if (supervisores.length === 0) {
    return (
      <div className="w-full space-y-4">
        <div className="flex justify-end">
          <MonthSwitcher selectedMonth={monthValue} />
        </div>
        <div className="rounded-2xl border border-slate-200/60 bg-white px-6 py-16 text-center shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#EAF0FB] text-[#003373]">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
              />
            </svg>
          </div>
          <h3 className="text-sm font-semibold text-[#141414]">
            No hay supervisores con asignaciones en este mes
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-[#5f6775]">
            Cambia el mes o verifica que existan usuarios con el rol Supervisor.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Equipo
          </p>
          <p className="text-sm font-semibold text-[#141414]">
            {supervisores.length} supervisor{supervisores.length === 1 ? "" : "es"}
          </p>
        </div>
        <MonthSwitcher selectedMonth={monthValue} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {supervisores.map((s) => (
          <SupervisorCard key={s.id} s={s} href={supervisorDetailHref(s, monthValue)} />
        ))}
      </div>
    </div>
  );
}
