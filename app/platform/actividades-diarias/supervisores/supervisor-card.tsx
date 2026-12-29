"use client";

import { useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { ChevronDown, ChevronRight } from "@/components/ui/icons";
import { SupervisorCardCharts } from "./supervisor-card-charts";

export type SupervisorCardView = {
  id: string;
  name: string;
  email: string | null;
  turno: string | null;
  avatarUrl: string | null;
  stats: {
    spark: number[];
    reportesMes: number;
    actividadesMes: number;
    extraordinarias: number;
    evidenciaPct: number;
  };
};

export function SupervisorCard({ supervisor }: { supervisor: SupervisorCardView }) {
  const [open, setOpen] = useState(false);

  return (
    <article className="h-fit self-start rounded-2xl border border-[#e7e9ed] bg-white p-5 shadow-[0_2px_8px_rgba(18,32,56,0.04)] transition-shadow hover:shadow-[0_8px_24px_rgba(18,32,56,0.08)]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="w-full text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#003373]/20"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold tracking-[-0.02em] text-[#172033]">
              {supervisor.name}
            </h2>
            <span className="mt-2 inline-flex items-center rounded-full bg-[#eaf0fb] px-2.5 py-1 text-xs font-medium text-[#003373]">
              Supervisor
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Avatar
              src={supervisor.avatarUrl}
              alt={supervisor.name}
              initials={supervisor.name}
              className="h-11 w-11 border-2 border-[#dce7f7] bg-[#eaf0fb] text-sm text-[#003373]"
            />
            <ChevronDown
              size={18}
              className={`shrink-0 text-[#8b93a1] transition-transform ${open ? "rotate-180" : ""}`}
            />
          </div>
        </div>

        <dl className="mt-5 space-y-3 border-t border-[#f0f1f3] pt-4 text-sm">
          <div className="flex items-start justify-between gap-4">
            <dt className="shrink-0 text-[#858b98]">Turno</dt>
            <dd className="text-right font-medium text-[#343b49]">
              {supervisor.turno || "Sin turno registrado"}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="shrink-0 text-[#858b98]">Correo</dt>
            <dd className="break-all text-right font-medium text-[#343b49]">
              {supervisor.email || "Sin correo registrado"}
            </dd>
          </div>
        </dl>
      </button>

      {open ? (
        <SupervisorCardCharts
          chartId={supervisor.id}
          spark={supervisor.stats.spark}
          reportesMes={supervisor.stats.reportesMes}
          actividadesMes={supervisor.stats.actividadesMes}
          extraordinarias={supervisor.stats.extraordinarias}
          evidenciaPct={supervisor.stats.evidenciaPct}
        />
      ) : null}

      <Link
        href={`/platform/actividades-diarias/supervisores/${supervisor.id}`}
        className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#003373] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,51,115,0.16)] transition hover:bg-[#0A4A9E] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#003373]/20"
      >
        Ver actividades
        <ChevronRight size={16} />
      </Link>
    </article>
  );
}
