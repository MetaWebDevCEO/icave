import Link from "next/link";
import type { StatusBucket } from "./shared";

export type TimelineTask = {
  id: string;
  title: string;
  statusLabel: string;
  bucket: StatusBucket;
  priority: string;
  dateLabel: string;
  href: string;
  atrasada: boolean;
  extemporanea: boolean;
};

function IconAssigned() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 5.2h8a1.6 1.6 0 0 1 1.6 1.6v10.4A1.6 1.6 0 0 1 16 18.8H8a1.6 1.6 0 0 1-1.6-1.6V6.8A1.6 1.6 0 0 1 8 5.2Z" />
      <path d="M9.4 9.2h5.2M9.4 12h5.2M9.4 14.8h3.4" />
      <path d="M10.2 5.2V4.4a1.8 1.8 0 0 1 3.6 0v.8" />
    </g>
  );
}

function IconInProgress() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="7.2" />
      <path d="M12 8.2v4.2l2.8 1.7" />
    </g>
  );
}

function IconSubmitted() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15.8V6.4" />
      <path d="M8.4 9.8 12 6.2l3.6 3.6" />
      <path d="M6.2 17.8h11.6" />
    </g>
  );
}

function IconCompleted() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="7.2" />
      <path d="M8.8 12.2 11.1 14.4 15.4 9.6" />
    </g>
  );
}

const STEPS = [
  { key: "asignada", label: "Asignada", icon: <IconAssigned /> },
  { key: "curso", label: "En curso", icon: <IconInProgress /> },
  { key: "entregada", label: "Entregada", icon: <IconSubmitted /> },
  { key: "completada", label: "Completada", icon: <IconCompleted /> },
] as const;

function filledCount(bucket: StatusBucket) {
  if (bucket === "completadas") return 4;
  if (bucket === "entregadas") return 3;
  return 2;
}

function statusMeta(bucket: StatusBucket, atrasada: boolean, extemporanea: boolean) {
  if (atrasada || extemporanea) {
    return {
      pill: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-100/80",
      dot: "bg-rose-500",
      bar: "#e11d48",
      label: atrasada ? "Atrasada" : "Extemporánea",
      step: "bg-rose-500 text-white shadow-[0_0_0_3px_rgba(225,29,72,0.16)]",
      track: "bg-rose-500",
    };
  }
  if (bucket === "completadas") {
    return {
      pill: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-100/80",
      dot: "bg-emerald-500",
      bar: "#10b981",
      label: null as string | null,
      step: "bg-emerald-500 text-white shadow-[0_0_0_3px_rgba(16,185,129,0.18)]",
      track: "bg-emerald-500",
    };
  }
  if (bucket === "entregadas") {
    return {
      pill: "bg-[#EAF0FB] text-[#003373] ring-1 ring-inset ring-[#d5e3f8]",
      dot: "bg-[#009ADD]",
      bar: "#009ADD",
      label: null,
      step: "bg-[#009ADD] text-white shadow-[0_0_0_3px_rgba(0,154,221,0.18)]",
      track: "bg-[#009ADD]",
    };
  }
  return {
    pill: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-100/80",
    dot: "bg-amber-500",
    bar: "#f59e0b",
    label: null,
    step: "bg-[#003373] text-white shadow-[0_0_0_3px_rgba(0,51,115,0.16)]",
    track: "bg-[#003373]",
  };
}

function priorityMeta(priority: string) {
  const value = priority.toLowerCase();
  if (value.includes("urg") && !value.includes("no")) {
    return { wrap: "text-rose-600 bg-rose-50 ring-rose-100", flag: "#e11d48" };
  }
  if (value.includes("med")) {
    return { wrap: "text-amber-700 bg-amber-50 ring-amber-100", flag: "#f59e0b" };
  }
  if (value.includes("no")) {
    return { wrap: "text-emerald-700 bg-emerald-50 ring-emerald-100", flag: "#10b981" };
  }
  return { wrap: "text-slate-500 bg-slate-50 ring-slate-100", flag: "#94a3b8" };
}

function Stepper({
  active,
  trackClass,
  currentClass,
}: {
  active: number;
  trackClass: string;
  currentClass: string;
}) {
  const progress = Math.min(Math.max(active, 1), 4);

  return (
    <div className="relative flex w-full max-w-[220px] items-center justify-between">
      <span className="absolute left-[14px] right-[14px] top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-[#e8ecf2]" />
      <span
        className={`absolute left-[14px] top-1/2 h-[2px] -translate-y-1/2 rounded-full transition-[width] duration-500 ${trackClass}`}
        style={{
          width:
            progress <= 1
              ? "0px"
              : `calc((100% - 28px) * ${(progress - 1) / 3})`,
        }}
      />
      {STEPS.map((step, index) => {
        const done = index < progress - 1;
        const current = index === progress - 1;
        const filled = done || current;

        return (
          <span
            key={step.key}
            title={step.label}
            className={`relative z-[1] grid h-7 w-7 place-items-center rounded-full transition-all duration-300 ${
              current
                ? currentClass
                : done
                  ? "bg-[#003373] text-white"
                  : "bg-white text-[#b0b8c4] ring-1 ring-[#e2e8f0]"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
              {step.icon}
            </svg>
            {filled ? null : null}
          </span>
        );
      })}
    </div>
  );
}

function TaskRow({ task }: { task: TimelineTask }) {
  const active = filledCount(task.bucket);
  const tone = statusMeta(task.bucket, task.atrasada, task.extemporanea);
  const priority = priorityMeta(task.priority);
  const currentStep = STEPS[Math.min(active, 4) - 1];

  return (
    <li>
      <Link
        href={task.href}
        className="group relative flex flex-col gap-3.5 overflow-hidden rounded-2xl border border-[#e8ecf2] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9daf5] hover:shadow-[0_10px_28px_rgba(0,51,115,0.08)] sm:px-5"
      >
        <span
          className="absolute inset-y-3 left-0 w-[3px] rounded-r-full opacity-90 transition-opacity group-hover:opacity-100"
          style={{ backgroundColor: tone.bar }}
          aria-hidden="true"
        />

        <div className="flex min-w-0 items-start justify-between gap-3 pl-1.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone.pill}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                {tone.label ?? task.statusLabel}
              </span>
              {task.priority && task.priority !== "—" ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ring-1 ring-inset ${priority.wrap}`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-[2px]"
                    style={{ backgroundColor: priority.flag }}
                    aria-hidden="true"
                  />
                  {task.priority}
                </span>
              ) : null}
            </div>

            <h3 className="mt-2.5 text-[15px] font-semibold leading-snug tracking-[-0.02em] text-[#1b2330] [overflow-wrap:anywhere] transition-colors group-hover:text-[#003373]">
              <span className="line-clamp-2">{task.title}</span>
            </h3>
          </div>

          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#f4f6fa] text-[#8b95a5] transition-all group-hover:bg-[#EAF0FB] group-hover:text-[#003373]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="M9 5l7 7-7 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>

        <div className="flex flex-col gap-3 border-t border-[#f0f3f8] pt-3 pl-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9aa3b2]">
              {currentStep?.label ?? "Avance"}
            </p>
            <Stepper active={active} trackClass={tone.track} currentClass={tone.step} />
          </div>

          <div className="flex items-center gap-3 sm:shrink-0">
            <div className="rounded-xl bg-[#f6f8fb] px-3 py-2 sm:min-w-[7.25rem] sm:text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9aa3b2]">
                Fecha
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums tracking-tight text-[#1b2330]">
                {task.dateLabel}
              </p>
            </div>
          </div>
        </div>
      </Link>
    </li>
  );
}

export function TaskTimelineList({ tasks }: { tasks: TimelineTask[] }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-[13px] font-semibold tracking-tight text-[#1b2330]">
            Entrega de actividades
          </h2>
          <p className="mt-0.5 text-[11px] text-[#8b95a5]">
            Asignada → En curso → Entregada → Completada
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#003373] ring-1 ring-inset ring-[#dce7f7] shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#009ADD]" />
          {tasks.length} {tasks.length === 1 ? "tarea" : "tareas"}
        </span>
      </div>

      <ul className="flex flex-col gap-2.5">
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} />
        ))}
      </ul>
    </section>
  );
}
