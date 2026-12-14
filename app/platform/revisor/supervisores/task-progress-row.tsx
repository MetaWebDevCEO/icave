"use client";

import Link from "next/link";
import type { StatusBucket } from "./shared";

type Props = {
  title: string;
  href: string;
  bucket: StatusBucket;
  statusLabel: string;
  dateLabel: string;
  priorityLabel: string;
  atrasada?: boolean;
  extemporanea?: boolean;
};

const STEPS = [
  {
    key: "asignada",
    label: "Asignada",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
      />
    ),
  },
  {
    key: "curso",
    label: "En curso",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21"
      />
    ),
  },
  {
    key: "entregada",
    label: "Entregada",
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0H18m-2.25-4.5V5.625A2.625 2.625 0 0013.125 3H6.375A2.625 2.625 0 003.75 5.625v9.75"
      />
    ),
  },
  {
    key: "completada",
    label: "Completada",
    icon: (
      <>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
        />
      </>
    ),
  },
] as const;

function stepIndex(bucket: StatusBucket) {
  if (bucket === "completadas") return 3;
  if (bucket === "entregadas") return 2;
  return 0;
}

function badgeTone(bucket: StatusBucket, atrasada?: boolean, extemporanea?: boolean) {
  if (atrasada || extemporanea) {
    return {
      wrap: "bg-rose-50 text-rose-700",
      dot: "bg-rose-500",
      label: atrasada ? "Atrasada" : "Extemporánea",
    };
  }
  if (bucket === "completadas") {
    return { wrap: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500", label: null as string | null };
  }
  if (bucket === "entregadas") {
    return { wrap: "bg-[#EAF0FB] text-[#003373]", dot: "bg-[#009ADD]", label: null };
  }
  return { wrap: "bg-amber-50 text-amber-700", dot: "bg-amber-500", label: null };
}

export function TaskProgressRow({
  title,
  href,
  bucket,
  statusLabel,
  dateLabel,
  priorityLabel,
  atrasada,
  extemporanea,
}: Props) {
  const active = stepIndex(bucket);
  const tone = badgeTone(bucket, atrasada, extemporanea);

  return (
    <article className="rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.04)] dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-[#141414] dark:text-zinc-50">{title}</h3>
          <p className="mt-0.5 text-[11px] text-slate-400">Prioridad · {priorityLabel}</p>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-[#003373] transition-colors hover:bg-[#EAF0FB] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          Ir a actividad
        </Link>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
        <div className="flex min-w-0 flex-1 items-center" aria-label="Progreso de la tarea">
          {STEPS.map((step, index) => {
            const reached = index <= active;
            return (
              <div key={step.key} className="flex min-w-0 flex-1 items-center last:flex-none">
                <span
                  title={step.label}
                  className={`relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors ${
                    reached
                      ? "bg-[#0f172a] text-white dark:bg-[#003373]"
                      : "bg-slate-200 text-slate-400 dark:bg-zinc-800 dark:text-zinc-500"
                  }`}
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    {step.icon}
                  </svg>
                </span>
                {index < STEPS.length - 1 ? (
                  <span
                    className={`mx-1 h-[3px] min-w-[1.25rem] flex-1 rounded-full ${
                      index < active ? "bg-[#0f172a] dark:bg-[#003373]" : "bg-slate-200 dark:bg-zinc-800"
                    }`}
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone.wrap}`}>
            <span className={`grid h-4 w-4 place-items-center rounded-full ${tone.dot} text-white`}>
              <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </span>
            {tone.label ?? statusLabel}
          </span>
          <span className="min-w-[5.5rem] text-right text-sm font-medium tabular-nums text-[#141414] dark:text-zinc-100">
            {dateLabel}
          </span>
        </div>
      </div>
    </article>
  );
}
