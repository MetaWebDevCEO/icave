"use client";

import { useState } from "react";
import type { DashboardKpi, DashboardModel, DashboardPoint } from "./dashboard-model";

type RangeKey = "semanal" | "mensual" | "anual";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "semanal", label: "Semanal" },
  { key: "mensual", label: "Mensual" },
  { key: "anual", label: "Anual" },
];

const ROWS = 12;

function formatCount(value: number) {
  return value.toLocaleString("es-MX");
}

function formatDelta(delta: number) {
  const abs = Math.abs(delta).toLocaleString("es-MX", { maximumFractionDigits: 1 });
  return `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${abs}`;
}

function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-12 items-end gap-[3px]" aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className="w-[4px] rounded-[1px] bg-[#1c1c1c] dark:bg-zinc-100"
          style={{
            height: `${Math.max(value === 0 ? 8 : 18, (value / max) * 100)}%`,
            opacity: value === 0 ? 0.18 : 1,
          }}
        />
      ))}
    </div>
  );
}

function KpiCard({
  label,
  kpi,
  suffix,
}: {
  label: string;
  kpi: DashboardKpi;
  suffix?: string;
}) {
  const up = (kpi.delta ?? 0) >= 0;
  return (
    <article className="flex min-h-[148px] flex-col justify-between rounded-[22px] border border-[#eceef2] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(20,24,32,0.04)] dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b919c]">
            {label}
          </p>
          <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.04em] text-[#16181d] dark:text-zinc-50">
            {formatCount(kpi.value)}
            {suffix ? (
              <span className="ml-1.5 text-[15px] font-medium tracking-normal text-[#8b919c]">
                {suffix}
              </span>
            ) : null}
          </p>
        </div>
        <Spark values={kpi.spark} />
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="h-4 w-4 rounded-full border border-[#e3e6eb] dark:border-zinc-700" aria-hidden="true" />
        {kpi.delta === null ? (
          <span className="text-[12px] text-[#9aa1ad]">Sin mes anterior</span>
        ) : (
          <span className={`text-[12px] font-medium ${up ? "text-[#1f9d55]" : "text-[#d64545]"}`}>
            {formatDelta(kpi.delta)}{" "}
            <span className="font-normal text-[#8b919c]">vs mes anterior</span>
          </span>
        )}
      </div>
    </article>
  );
}

function axisMax(points: DashboardPoint[]) {
  const peak = Math.max(...points.map((point) => point.reportes + point.otras), 0);
  if (peak <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const step = magnitude / 2 || 1;
  return Math.ceil(peak / step) * step;
}

function PixelTrend({ points }: { points: DashboardPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = axisMax(points);
  const ticks = [max, Math.round((max * 2) / 3), Math.round(max / 3), 0];
  const columnsWide = points.length > 20 ? 1 : 3;
  const cell = points.length > 20 ? 8 : 13;
  const gap = 3;
  const columnWidth = columnsWide * cell + (columnsWide - 1) * gap;
  const chartHeight = ROWS * cell + (ROWS - 1) * gap;

  return (
    <div className="flex gap-3">
      <div
        className="flex w-8 shrink-0 flex-col justify-between text-right text-[11px] text-[#a0a6b0]"
        style={{ height: chartHeight }}
      >
        {ticks.map((tick, index) => (
          <span key={`${tick}-${index}`}>{formatCount(tick)}</span>
        ))}
      </div>
      <div className="min-w-0 flex-1 overflow-x-auto">
        <div className="relative mx-auto w-max" onMouseLeave={() => setActive(null)}>
          <div className="flex items-end" style={{ gap }}>
            {points.map((point, index) => {
              const total = point.reportes + point.otras;
              const filled = total === 0 ? 0 : Math.max(1, Math.round((total / max) * ROWS));
              const black = total === 0 ? 0 : Math.min(filled, Math.round((point.reportes / total) * filled));
              const gray = filled - black;
              return (
                <button
                  key={`${point.hint}-${index}`}
                  type="button"
                  className="grid content-end"
                  style={{
                    width: columnWidth,
                    height: chartHeight,
                    gridTemplateColumns: `repeat(${columnsWide}, ${cell}px)`,
                    gridTemplateRows: `repeat(${ROWS}, ${cell}px)`,
                    gap,
                  }}
                  onMouseEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  aria-label={`${point.hint}: ${point.reportes} reportes, ${point.otras} otras`}
                >
                  {Array.from({ length: ROWS * columnsWide }, (_, offset) => {
                    const rowFromTop = Math.floor(offset / columnsWide);
                    const rowFromBottom = ROWS - 1 - rowFromTop;
                    const tone =
                      rowFromBottom < black ? "black" : rowFromBottom < black + gray ? "gray" : "empty";
                    return (
                      <span
                        key={offset}
                        className={
                          tone === "black"
                            ? "rounded-[3px] bg-[#1a1d21]"
                            : tone === "gray"
                              ? "rounded-[3px] bg-[#d5dae2]"
                              : "rounded-[3px] bg-[#f2f3f5] dark:bg-zinc-800"
                        }
                      />
                    );
                  })}
                </button>
              );
            })}
          </div>
          {active !== null && points[active] ? (
            <div
              className="pointer-events-none absolute top-4 z-10 w-44 -translate-x-1/2 rounded-2xl border border-[#eceef2] bg-white px-3.5 py-3 shadow-[0_12px_30px_rgba(20,24,32,0.12)] dark:border-zinc-700 dark:bg-zinc-900"
              style={{
                left: active * (columnWidth + gap) + columnWidth / 2,
              }}
            >
              <p className="text-[13px] font-semibold text-[#1c1f26] dark:text-zinc-50">
                {points[active].hint}
              </p>
              <p className="mt-2 flex items-center gap-2 text-[12px] text-[#667085]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#d5dae2]" />
                Otras
                <span className="ml-auto font-semibold text-[#1c1f26] dark:text-zinc-100">
                  {formatCount(points[active].otras)}
                </span>
              </p>
              <p className="mt-1 flex items-center gap-2 text-[12px] text-[#667085]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1a1d21]" />
                Reportes
                <span className="ml-auto font-semibold text-[#1c1f26] dark:text-zinc-100">
                  {formatCount(points[active].reportes)}
                </span>
              </p>
            </div>
          ) : null}
          <div className="mt-3 flex" style={{ gap }}>
            {points.map((point, index) => {
              const step = points.length > 20 ? 5 : 1;
              const show = index % step === 0 || index === points.length - 1;
              return (
                <span
                  key={`${point.label}-${index}`}
                  className="text-center text-[10px] font-medium uppercase tracking-[0.08em] text-[#9aa1ad]"
                  style={{ width: columnWidth }}
                >
                  {show ? point.label : ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardView({
  nombre,
  esRevisor,
  model,
}: {
  nombre: string;
  esRevisor: boolean;
  model: DashboardModel;
}) {
  const [range, setRange] = useState<RangeKey>("mensual");
  const points = model.series[range];
  const total = points.reduce((sum, point) => sum + point.reportes + point.otras, 0);

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 rounded-[28px] bg-white px-4 py-5 shadow-[0_1px_2px_rgba(20,24,32,0.04)] dark:bg-zinc-950 md:px-6 md:py-6">
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="text-[13px] text-[#8b919c]">
          Dashboard <span className="px-1 text-[#c5cad3]">›</span>{" "}
          <span className="font-medium text-[#3c4250] dark:text-zinc-200">Resumen</span>
        </p>
      </div>

      <h1 className="px-1 text-[32px] font-semibold tracking-[-0.045em] text-[#17191e] dark:text-zinc-50">
        Bienvenido de nuevo, {nombre}
      </h1>
      <p className="-mt-2 px-1 text-sm text-[#8b919c]">
        {esRevisor
          ? "Reportes diarios de todos los supervisores."
          : "Tus reportes diarios y las otras actividades del turno."}
      </p>

      <section className="grid gap-3 md:grid-cols-3">
        <KpiCard label="Actividades del mes" kpi={model.kpis.total} />
        <KpiCard label="Con evidencia" kpi={model.kpis.evidencia} suffix="archivos" />
        <KpiCard label="Otras actividades" kpi={model.kpis.otras} />
      </section>

      <section className="rounded-[26px] border border-[#eceef2] bg-white p-4 shadow-[0_1px_2px_rgba(20,24,32,0.04)] dark:border-zinc-800 dark:bg-zinc-950 md:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8b919c]">
            Tendencia de reportes
          </p>
        </div>
        <div className="rounded-[22px] border border-[#f0f2f5] bg-[#fbfbfc] p-4 dark:border-zinc-800 dark:bg-zinc-900/40 md:p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] text-[#667085]">
              Total del periodo:{" "}
              <span className="text-[28px] font-semibold tracking-[-0.04em] text-[#17191e] dark:text-zinc-50">
                {formatCount(total)}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b919c]">
                <span className="h-2.5 w-2.5 rounded-full border border-[#c5cad3]" />
                Otras
              </span>
              <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b919c]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1a1d21]" />
                Reportes
              </span>
              <div className="inline-flex rounded-full bg-[#eef0f3] p-1 dark:bg-zinc-800">
                {RANGES.map((item) => {
                  const selected = item.key === range;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setRange(item.key)}
                      className={
                        selected
                          ? "rounded-full bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#1c1f26] shadow-sm dark:bg-zinc-950 dark:text-zinc-50"
                          : "rounded-full px-3.5 py-1.5 text-[13px] text-[#8b919c]"
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <PixelTrend key={range} points={points} />
        </div>
      </section>
    </div>
  );
}

