"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { Avatar } from "@/components/ui/avatar";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

export const analyticsCard =
  "rounded-2xl border border-slate-200/60 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.04)] dark:border-zinc-800 dark:bg-zinc-950";

export const NAVY = "#003373";
export const CYAN = "#009ADD";
export const BLUE = "#0A4A9E";
export const MIST = "#9FC2FF";
export const PALE = "#dce7f7";

export function useCount(target: number, digits = 0) {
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

export function AnalyticsFrame({ children }: { children: ReactNode }) {
  return (
    <div className="-m-4 flex h-auto min-h-dvh flex-col gap-3 overflow-x-hidden bg-[#f4f5f7] p-3 text-[#141414] lg:h-dvh lg:min-h-0 lg:p-4 dark:bg-zinc-950 dark:text-zinc-50">
      {children}
    </div>
  );
}

export function Donut({ value }: { value: number }) {
  const ready = useReveal(String(value));
  const radius = 16;
  const length = 2 * Math.PI * radius;
  const dash = ready ? (Math.min(100, Math.max(0, value)) / 100) * length : 0;
  return (
    <svg viewBox="0 0 44 44" className="h-14 w-14 shrink-0">
      <defs>
        <linearGradient id="gestion-donut" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={NAVY} />
          <stop offset="100%" stopColor={CYAN} />
        </linearGradient>
      </defs>
      <circle cx="22" cy="22" r={radius} fill="none" stroke="#EAF0FB" strokeWidth="5" />
      <circle
        cx="22"
        cy="22"
        r={radius}
        fill="none"
        stroke="url(#gestion-donut)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${length}`}
        transform="rotate(-90 22 22)"
        className="transition-[stroke-dasharray] duration-700 ease-out"
      />
    </svg>
  );
}

export function Sparkline({ values }: { values: number[] }) {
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
        <linearGradient id="gestion-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={CYAN} stopOpacity="0.35" />
          <stop offset="100%" stopColor={CYAN} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${height} ${coords.join(" ")} ${width},${height}`} fill="url(#gestion-spark)" />
      <polyline points={coords.join(" ")} fill="none" stroke={NAVY} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Rings({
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
          <li key={item.label}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="text-xs font-semibold tabular-nums">{Math.round(item.value)}%</span>
            </div>
            <p className="truncate pl-3.5 text-[11px] text-slate-400">{item.hint}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PeriodPills({
  value,
  onChange,
}: {
  value: "semanal" | "mensual" | "trimestral";
  onChange: (value: "semanal" | "mensual" | "trimestral") => void;
}) {
  const options = [
    ["semanal", "Semanal"],
    ["mensual", "Mensual"],
    ["trimestral", "Trimestral"],
  ] as const;
  return (
    <div className="flex rounded-full bg-slate-100 p-0.5 text-xs font-medium dark:bg-zinc-900">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={`rounded-full px-3 py-1 transition-colors ${
            value === id ? "bg-white text-[#003373] shadow-sm dark:bg-zinc-800 dark:text-zinc-50" : "text-slate-500"
          }`}
        >
          {label}
        </button>
      ))}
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

export function AreaTrend({
  data,
  series,
}: {
  data: Array<Record<string, string | number>>;
  series: { key: string; name: string; color: string }[];
}) {
  const rawId = useId().replace(/:/g, "");
  const config = Object.fromEntries(series.map((item) => [item.key, { label: item.name, color: item.color }])) satisfies ChartConfig;
  return (
    <ChartContainer config={config} className="aspect-auto min-h-0 w-full flex-1">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          {series.map((item) => (
            <linearGradient key={item.key} id={`${rawId}-${item.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={item.color} stopOpacity={0.34} />
              <stop offset="100%" stopColor={item.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="4 4" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
        <YAxis width={28} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
        <Tooltip content={<TrendTooltip />} cursor={{ stroke: MIST, strokeDasharray: "4 4" }} />
        {series.map((item, index) => (
          <Area
            key={item.key}
            type="monotone"
            name={item.name}
            dataKey={item.key}
            stroke={item.color}
            fill={`url(#${rawId}-${item.key})`}
            strokeWidth={2.4}
            animationDuration={900 + index * 80}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}

export function SolidBars({
  data,
}: {
  data: { label: string; value: number; color?: string }[];
}) {
  const config = { value: { label: "Actividades", color: NAVY } } satisfies ChartConfig;
  if (data.length === 0) return <p className="m-auto text-sm text-slate-400">Sin datos en este mes.</p>;
  return (
    <ChartContainer config={config} className="aspect-auto min-h-0 w-full flex-1">
      <BarChart data={data} margin={{ top: 12, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#e2e8f0" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: "#94a3b8" }}
          tickFormatter={(value: string) => (value.length > 12 ? `${value.slice(0, 11)}…` : value)}
        />
        <Tooltip content={<TrendTooltip />} cursor={{ fill: "rgba(0,51,115,0.06)" }} />
        <Bar dataKey="value" name="Actividades" fill={NAVY} radius={[6, 6, 0, 0]} animationDuration={800} />
      </BarChart>
    </ChartContainer>
  );
}

export function LoadBars({
  items,
  max,
  token,
}: {
  items: { label: string; value: number; avatarUrl?: string | null }[];
  max?: number;
  token: string;
}) {
  const ready = useReveal(token);
  const ceiling = max ?? Math.max(...items.map((item) => item.value), 1);
  if (items.length === 0) return <p className="m-auto text-sm text-slate-400">Sin datos en este mes.</p>;
  const showAvatars = items.some((item) => item.avatarUrl !== undefined);
  return (
    <ul className="mt-3 flex min-h-0 flex-1 flex-col justify-center gap-3">
      {items.map((item, index) => {
        const width = Math.max(8, Math.round((item.value / ceiling) * 100));
        return (
          <li
            key={item.label}
            className={`grid items-center gap-2 ${
              showAvatars
                ? "grid-cols-[1.75rem_5rem_minmax(0,1fr)_2rem]"
                : "grid-cols-[5.5rem_minmax(0,1fr)_2rem]"
            }`}
          >
            {showAvatars ? (
              <Avatar
                src={item.avatarUrl}
                alt={item.label}
                initials={item.label}
                className="h-7 w-7 text-[9px] ring-1 ring-white dark:ring-zinc-950"
              />
            ) : null}
            <span className="truncate text-[11px] font-medium text-slate-600 dark:text-zinc-300">{item.label}</span>
            <span className="h-2 overflow-hidden rounded-full bg-[#EAF0FB] dark:bg-zinc-800">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-[#003373] to-[#009ADD] transition-[width] duration-700 ease-out"
                style={{ width: ready ? `${width}%` : "0%", transitionDelay: `${index * 70}ms` }}
              />
            </span>
            <span className="text-right text-[11px] font-semibold tabular-nums text-[#003373]">{item.value}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function initials(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "•";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

function currentYmKey() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function shiftYm(ym: string, delta: number) {
  const [year, month] = ym.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(ym: string) {
  const [year, month] = ym.split("-").map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, 1)).toLocaleDateString("es-MX", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function MonthSwitcher({
  selectedMonth,
  monthsBack = 11,
}: {
  selectedMonth: string;
  monthsBack?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = currentYmKey();
  const options = Array.from({ length: monthsBack + 1 }, (_, index) => shiftYm(current, -index));
  if (selectedMonth && !options.includes(selectedMonth) && /^\d{4}-\d{2}$/.test(selectedMonth)) {
    options.push(selectedMonth);
    options.sort((a, b) => b.localeCompare(a));
  }
  const oldest = options[options.length - 1]!;
  const canPrev = selectedMonth > oldest;
  const canNext = selectedMonth < current;

  const goTo = (ym: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (ym === current) params.delete("month");
    else params.set("month", ym);
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <div className="flex items-center gap-1 rounded-full border border-slate-200/60 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
      <button
        type="button"
        aria-label="Mes anterior"
        disabled={!canPrev}
        onClick={() => goTo(shiftYm(selectedMonth, -1))}
        className="grid h-8 w-8 place-items-center rounded-full text-[#003373] transition-colors hover:bg-[#EAF0FB] disabled:cursor-not-allowed disabled:opacity-30"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <select
        aria-label="Mes"
        value={selectedMonth}
        onChange={(event) => goTo(event.target.value)}
        className="h-8 min-w-[7.5rem] appearance-none bg-transparent px-1 text-center text-xs font-semibold capitalize text-[#003373] outline-none dark:text-zinc-100"
      >
        {options.map((ym) => (
          <option key={ym} value={ym}>
            {monthLabel(ym)}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="Mes siguiente"
        disabled={!canNext}
        onClick={() => goTo(shiftYm(selectedMonth, 1))}
        className="grid h-8 w-8 place-items-center rounded-full text-[#003373] transition-colors hover:bg-[#EAF0FB] disabled:cursor-not-allowed disabled:opacity-30"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
