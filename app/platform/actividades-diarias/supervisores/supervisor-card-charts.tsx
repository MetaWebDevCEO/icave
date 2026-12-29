type SupervisorCardChartsProps = {
  chartId: string;
  spark: number[];
  reportesMes: number;
  actividadesMes: number;
  extraordinarias: number;
  evidenciaPct: number;
};

function Donut({ value, gradientId }: { value: number; gradientId: string }) {
  const radius = 18;
  const length = 2 * Math.PI * radius;
  const dash = (Math.min(100, Math.max(0, value)) / 100) * length;
  return (
    <svg viewBox="0 0 48 48" className="h-14 w-14 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#003373" />
          <stop offset="100%" stopColor="#009ADD" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r={radius} fill="none" stroke="#EAF0FB" strokeWidth="6" />
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${length}`}
        transform="rotate(-90 24 24)"
      />
    </svg>
  );
}

function Sparkline({ values, gradientId }: { values: number[]; gradientId: string }) {
  const width = 240;
  const height = 56;
  const series = values.length > 0 ? values : [0];
  const max = Math.max(...series, 1);
  const step = series.length > 1 ? width / (series.length - 1) : 0;
  const coords = series.map((value, index) => {
    const x = series.length === 1 ? width / 2 : index * step;
    const y = height - 6 - (value / max) * (height - 14);
    return `${x},${y}`;
  });

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-14 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#009ADD" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#009ADD" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${height} ${coords.join(" ")} ${width},${height}`}
        fill={`url(#${gradientId})`}
      />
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

function Bars({
  reportesMes,
  actividadesMes,
  extraordinarias,
}: {
  reportesMes: number;
  actividadesMes: number;
  extraordinarias: number;
}) {
  const bars = [
    { label: "Reportes", value: reportesMes },
    { label: "Acts.", value: actividadesMes },
    { label: "Extras", value: extraordinarias },
  ];
  const max = Math.max(...bars.map((bar) => bar.value), 1);

  return (
    <div className="flex h-[72px] items-end justify-around gap-2 px-1 pb-0.5">
      {bars.map((bar) => (
        <div key={bar.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <div className="flex h-12 w-full items-end justify-center">
            <span
              className="w-5 rounded-t-md bg-[#003373]"
              style={{ height: `${Math.max((bar.value / max) * 100, bar.value > 0 ? 8 : 2)}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-[#8b93a1]">{bar.label}</span>
        </div>
      ))}
    </div>
  );
}

export function SupervisorCardCharts({
  chartId,
  spark,
  reportesMes,
  actividadesMes,
  extraordinarias,
  evidenciaPct,
}: SupervisorCardChartsProps) {
  const sparkId = `spark-${chartId}`;
  const donutId = `donut-${chartId}`;

  return (
    <div className="mt-4 space-y-2.5">
      <div className="rounded-xl bg-[#f7f9fc] px-2 pb-0.5 pt-2">
        <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8b93a1]">
          Actividad del mes
        </p>
        <Sparkline values={spark} gradientId={sparkId} />
      </div>

      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-stretch gap-2">
        <div className="flex items-center rounded-xl bg-[#f7f9fc] px-2 py-1.5">
          <Donut value={evidenciaPct} gradientId={donutId} />
          <p className="max-w-[4.5rem] text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-[#8b93a1]">
            Con evidencia
          </p>
        </div>

        <div className="rounded-xl bg-[#f7f9fc] px-1 pb-0.5 pt-2">
          <p className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8b93a1]">
            Carga del mes
          </p>
          <Bars
            reportesMes={reportesMes}
            actividadesMes={actividadesMes}
            extraordinarias={extraordinarias}
          />
        </div>
      </div>
    </div>
  );
}
