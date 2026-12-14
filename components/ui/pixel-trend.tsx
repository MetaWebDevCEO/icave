"use client";

import { useEffect, useRef, useState } from "react";

export type PixelTone = "ink" | "mist" | "slate";

export type PixelSeries = {
  key: string;
  label: string;
  tone: PixelTone;
};

export type PixelPoint = {
  label: string;
  hint: string;
  values: Record<string, number>;
};

const FILL: Record<PixelTone, string> = {
  ink: "bg-[#1a1d21]",
  mist: "bg-[#d5dae2]",
  slate: "bg-[#8e95a3]",
};

const DOT: Record<PixelTone, string> = {
  ink: "bg-[#1a1d21]",
  mist: "bg-[#d5dae2]",
  slate: "bg-[#8e95a3]",
};

function formatCount(value: number) {
  return value.toLocaleString("es-MX");
}

function showLabel(index: number, total: number) {
  if (total <= 14) return true;
  const step = total > 24 ? 5 : 2;
  return index % step === 0 || index === total - 1;
}

export function PixelSpark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-12 items-end gap-[3px]" aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className="w-[5px] rounded-[2px] bg-[#1c1c1c] dark:bg-zinc-100"
          style={{
            height: `${value === 0 ? 14 : Math.max(32, Math.round((value / max) * 100))}%`,
            opacity: value === 0 ? 0.18 : 1,
          }}
        />
      ))}
    </div>
  );
}

export function PixelTrend({
  points,
  series,
  max,
  rows = 12,
}: {
  points: PixelPoint[];
  series: PixelSeries[];
  max?: number;
  rows?: number;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const peak = Math.max(
    max ?? 0,
    ...points.map((point) => series.reduce((sum, item) => sum + (point.values[item.key] ?? 0), 0)),
    1,
  );
  const axisTop = max ?? peak;
  const ticks = [axisTop, Math.round((axisTop * 2) / 3), Math.round(axisTop / 3), 0];
  const wide = points.length > 20 ? 1 : points.length > 12 ? 2 : 3;
  const gap = 3;
  const totalCols = Math.max(points.length, 1) * wide;
  const available = Math.max(0, width - 40);
  const rawCell = totalCols > 0 ? Math.floor((available - (totalCols - 1) * gap) / totalCols) : 8;
  const cell = Math.max(6, Math.min(16, rawCell));
  const plotHeight = rows * cell + (rows - 1) * gap;
  const plotWidth = totalCols * cell + (totalCols - 1) * gap;
  const totalValue = points.reduce(
    (sum, point) => sum + series.reduce((inner, item) => inner + (point.values[item.key] ?? 0), 0),
    0,
  );

  const stacks = points.map((point) => {
    const amounts = series.map((item) => point.values[item.key] ?? 0);
    const total = amounts.reduce((sum, value) => sum + value, 0);
    const filled = total === 0 ? 0 : Math.max(1, Math.round((total / peak) * rows));
    const shares = amounts.map((value) => (total === 0 ? 0 : Math.floor((value / total) * filled)));
    let used = shares.reduce((sum, value) => sum + value, 0);
    const order = amounts
      .map((value, index) => ({ value, index }))
      .sort((a, b) => b.value - a.value);
    let cursor = 0;
    while (used < filled && order.length > 0) {
      const target = order[cursor % order.length];
      if (target && amounts[target.index] > 0) {
        shares[target.index] += 1;
        used += 1;
      }
      cursor += 1;
      if (cursor > filled * series.length + 4) break;
    }
    return shares;
  });

  return (
    <div ref={frame} className="w-full">
      <div className="mb-4 flex flex-wrap items-center gap-4">
        {series.map((item) => (
          <span
            key={item.key}
            className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b919c]"
          >
            <span className={`h-2.5 w-2.5 rounded-full ${DOT[item.tone]} ${item.tone === "mist" ? "ring-1 ring-[#c5cad3]" : ""}`} />
            {item.label}
          </span>
        ))}
      </div>

      {width > 0 ? (
        <div className="flex gap-2">
          <div
            className="flex w-8 shrink-0 flex-col justify-between text-right text-[11px] tabular-nums text-[#a0a6b0]"
            style={{ height: plotHeight }}
          >
            {ticks.map((tick, index) => (
              <span key={`${tick}-${index}`}>{formatCount(tick)}</span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1" onMouseLeave={() => setActive(null)}>
            <div className="mx-auto" style={{ width: plotWidth }}>
              <div className="relative" style={{ width: plotWidth, height: plotHeight }}>
                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: `repeat(${totalCols}, ${cell}px)`,
                    gridTemplateRows: `repeat(${rows}, ${cell}px)`,
                    gap,
                  }}
                >
                  {Array.from({ length: rows }, (_, rowFromTop) =>
                  points.flatMap((point, index) => {
                    const shares = stacks[index] ?? [];
                    let filledFromBottom = 0;
                    const bands: { tone: PixelTone; from: number; to: number }[] = [];
                    series.forEach((item, seriesIndex) => {
                      const count = shares[seriesIndex] ?? 0;
                      if (count <= 0) return;
                      bands.push({
                        tone: item.tone,
                        from: filledFromBottom,
                        to: filledFromBottom + count,
                      });
                      filledFromBottom += count;
                    });
                    const rowFromBottom = rows - 1 - rowFromTop;
                    const band = bands.find(
                      (item) => rowFromBottom >= item.from && rowFromBottom < item.to,
                    );
                    return Array.from({ length: wide }, (_, column) => (
                      <span
                        key={`${point.hint}-${rowFromTop}-${column}`}
                        className={`rounded-[3px] ${band ? FILL[band.tone] : "bg-[#f3f4f6] dark:bg-zinc-800"}`}
                      />
                    ));
                  }),
                )}
                </div>
                <div className="absolute inset-0 flex">
                  {points.map((point, index) => (
                    <div
                      key={`${point.hint}-${index}`}
                      className="h-full"
                      style={{ width: wide * cell + (wide - 1) * gap + (index < points.length - 1 ? gap : 0) }}
                      onMouseEnter={() => setActive(index)}
                    />
                  ))}
                </div>
                {active !== null && points[active] ? (
                  <>
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-[#b7bec8]"
                      style={{
                        left:
                          active * wide * (cell + gap) +
                          (wide * cell + (wide - 1) * gap) / 2,
                      }}
                    />
                    <div
                      className="pointer-events-none absolute top-3 z-10 w-44 rounded-2xl border border-[#eceef2] bg-white px-3.5 py-3 shadow-[0_12px_30px_rgba(20,24,32,0.12)] dark:border-zinc-700 dark:bg-zinc-900"
                      style={{
                        left: active * (wide * cell + wide * gap) + (wide * cell) / 2,
                        transform: active < 2 ? "translateX(0)" : active > points.length - 3 ? "translateX(-100%)" : "translateX(-50%)",
                      }}
                    >
                      <p className="text-[13px] font-semibold text-[#1c1f26] dark:text-zinc-50">
                        {points[active].hint}
                      </p>
                      {series.map((item) => (
                        <p key={item.key} className="mt-1.5 flex items-center gap-2 text-[12px] text-[#667085]">
                          <span className={`h-1.5 w-1.5 rounded-full ${DOT[item.tone]}`} />
                          {item.label}
                          <span className="ml-auto font-semibold text-[#1c1f26] dark:text-zinc-100">
                            {formatCount(points[active].values[item.key] ?? 0)}
                          </span>
                        </p>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
              <div className="mt-2 flex" style={{ gap }}>
                {points.map((point, index) => (
                  <span
                    key={`${point.label}-${index}`}
                    className="text-center text-[10px] font-medium uppercase tracking-[0.08em] text-[#9aa1ad]"
                    style={{ width: wide * cell + (wide - 1) * gap }}
                  >
                    {showLabel(index, points.length) ? point.label : ""}
                  </span>
                ))}
              </div>
            </div>
            {totalValue === 0 ? (
              <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-[#8b919c]">
                Sin registros en este periodo
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="h-[240px]" />
      )}
    </div>
  );
}
