export type DashboardRow = {
  fecha: string | null;
  file_path: string | null;
  id_tipo_actividad?: number | null;
  tipo_actividad?: { nombre: string } | null;
  categoria_actividad?: string | null;
};

export type DashboardPoint = {
  label: string;
  hint: string;
  reportes: number;
  otras: number;
};

export type DashboardKpi = {
  value: number;
  delta: number | null;
  spark: number[];
};

export type DashboardModel = {
  kpis: {
    total: DashboardKpi;
    evidencia: DashboardKpi;
    otras: DashboardKpi;
  };
  series: {
    semanal: DashboardPoint[];
    mensual: DashboardPoint[];
    anual: DashboardPoint[];
  };
};

export type CalendarDay = { y: number; m: number; d: number };

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MONTHS_LONG = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function calendarParts(fecha: string | null | undefined): CalendarDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((fecha ?? "").trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

export function mexicoToday(now = new Date()): CalendarDay {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const parsed = calendarParts(parts);
  return parsed ?? { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dayKey(day: CalendarDay) {
  return `${day.y}-${pad(day.m)}-${pad(day.d)}`;
}

function monthKey(day: Pick<CalendarDay, "y" | "m">) {
  return `${day.y}-${pad(day.m)}`;
}

function addDays(day: CalendarDay, amount: number): CalendarDay {
  const date = new Date(Date.UTC(day.y, day.m - 1, day.d + amount));
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function weekday(day: CalendarDay) {
  return WEEKDAYS[new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay()] ?? "";
}

export function esOtraActividad(row: DashboardRow) {
  if (row.id_tipo_actividad === 3) return true;
  if (/extraordinaria/i.test(row.tipo_actividad?.nombre ?? "")) return true;
  return (row.categoria_actividad ?? "").trim() === "Otras actividades";
}

function delta(current: number, previous: number) {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return 100;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

type Bucket = { reportes: number; otras: number; evidencia: number };

function emptyBucket(): Bucket {
  return { reportes: 0, otras: 0, evidencia: 0 };
}

export function buildDashboardModel(rows: DashboardRow[], today = mexicoToday()): DashboardModel {
  const byDay = new Map<string, Bucket>();
  const touch = (key: string) => {
    const current = byDay.get(key) ?? emptyBucket();
    byDay.set(key, current);
    return current;
  };

  for (const row of rows) {
    const day = calendarParts(row.fecha);
    if (!day) continue;
    const bucket = touch(dayKey(day));
    if (esOtraActividad(row)) bucket.otras += 1;
    else bucket.reportes += 1;
    if (row.file_path) bucket.evidencia += 1;
  }

  const sumMonth = (y: number, m: number) => {
    const total = emptyBucket();
    const limit = daysInMonth(y, m);
    for (let d = 1; d <= limit; d += 1) {
      const bucket = byDay.get(dayKey({ y, m, d }));
      if (!bucket) continue;
      total.reportes += bucket.reportes;
      total.otras += bucket.otras;
      total.evidencia += bucket.evidencia;
    }
    return total;
  };

  const current = sumMonth(today.y, today.m);
  const previousMonth = today.m === 1 ? { y: today.y - 1, m: 12 } : { y: today.y, m: today.m - 1 };
  const previous = sumMonth(previousMonth.y, previousMonth.m);

  const sparkDays = Array.from({ length: 10 }, (_, index) => addDays(today, index - 9));
  const sparkOf = (pick: (bucket: Bucket) => number) =>
    sparkDays.map((day) => pick(byDay.get(dayKey(day)) ?? emptyBucket()));

  const semanal = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6)).map((day) => {
    const bucket = byDay.get(dayKey(day)) ?? emptyBucket();
    return {
      label: weekday(day),
      hint: `${weekday(day)} ${day.d} ${MONTHS[day.m - 1]}`,
      reportes: bucket.reportes,
      otras: bucket.otras,
    };
  });

  const mensual = Array.from({ length: daysInMonth(today.y, today.m) }, (_, index) => {
    const day = { y: today.y, m: today.m, d: index + 1 };
    const bucket = byDay.get(dayKey(day)) ?? emptyBucket();
    return {
      label: String(day.d),
      hint: `${day.d} de ${MONTHS_LONG[day.m - 1]}`,
      reportes: bucket.reportes,
      otras: bucket.otras,
    };
  });

  const anual = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const totals = sumMonth(today.y, month);
    return {
      label: MONTHS[index] ?? "",
      hint: `${MONTHS_LONG[index]} ${today.y}`,
      reportes: totals.reportes,
      otras: totals.otras,
    };
  });

  const kpi = (currentValue: number, previousValue: number, pick: (bucket: Bucket) => number): DashboardKpi => ({
    value: currentValue,
    delta: delta(currentValue, previousValue),
    spark: sparkOf(pick),
  });

  return {
    kpis: {
      total: kpi(current.reportes + current.otras, previous.reportes + previous.otras, (bucket) => bucket.reportes + bucket.otras),
      evidencia: kpi(current.evidencia, previous.evidencia, (bucket) => bucket.evidencia),
      otras: kpi(current.otras, previous.otras, (bucket) => bucket.otras),
    },
    series: { semanal, mensual, anual },
  };
}

