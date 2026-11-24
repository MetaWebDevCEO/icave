"use client";

import { CheckCircle, ClipboardCheck } from "@/components/ui/icons";

export function ActivityConfirmation({
  items,
  onBack,
  onConfirm,
  submitting,
}: {
  items: { label: string; value: string }[];
  onBack: () => void;
  onConfirm: () => void;
  submitting: boolean;
}) {
  return (
    <div className="grid gap-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#eaf0fb] text-[#315b90]">
          <ClipboardCheck size={19} />
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#003373]">
            Paso 2 de 2
          </p>
          <h3 className="mt-0.5 text-lg font-semibold tracking-[-0.03em] text-[#172033]">
            Confirma la actividad
          </h3>
          <p className="mt-1 text-sm leading-5 text-[#78827e]">
            Revisa que la información esté correcta antes de guardar el registro.
          </p>
        </div>
      </div>

      <dl className="divide-y divide-[#eceef2] rounded-2xl border border-[#e8eaf0] bg-[#fcfcfd] px-4 sm:px-5">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-wrap items-start justify-between gap-x-5 gap-y-1 py-3"
          >
            <dt className="text-[13px] text-[#7c8782]">{item.label}</dt>
            <dd className="max-w-[68%] break-words text-right text-[13px] font-semibold text-[#30384a]">
              {item.value || "—"}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0f4] pt-4">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-[#e2e6ed] bg-white px-4 text-sm font-medium text-[#596174] transition hover:bg-[#f7f8fb] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none">
            <path d="M11.5 4.5 6 10l5.5 5.5M6.5 10H16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Volver al formulario
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#003373] px-5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(0,51,115,0.16)] transition hover:bg-[#0A4A9E] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#003373]/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <CheckCircle size={16} />
          {submitting ? "Guardando…" : "Confirmar actividad"}
        </button>
      </div>
    </div>
  );
}
