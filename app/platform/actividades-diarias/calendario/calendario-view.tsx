"use client";

import { useMemo, useState } from "react";
import { SupervisorTurnoCalendar } from "@/app/platform/actividades-diarias/supervisores/[id]/turno-calendar";
import { personaVisible } from "@/app/platform/actividades-diarias/catalogo-reporte";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";
import type { CalendarioPersona } from "./personas";

export function ActividadesCalendarioView({
  rows,
  personas,
  esRevisor,
  initialYear,
  initialMonth,
  todayKey,
}: {
  rows: ActividadDiariaRow[];
  personas: Record<string, CalendarioPersona>;
  esRevisor: boolean;
  initialYear: number;
  initialMonth: number;
  todayKey: string;
}) {
  const [personaId, setPersonaId] = useState("todas");

  const supervisorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) {
      if (!row.user_id) continue;
      if (!map.has(row.user_id)) {
        map.set(row.user_id, personas[row.user_id]?.name ?? personaVisible(row));
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [personas, rows]);

  const filteredRows = useMemo(() => {
    if (!esRevisor || personaId === "todas") return rows;
    return rows.filter((row) => row.user_id === personaId);
  }, [esRevisor, personaId, rows]);

  return (
    <div className="mx-auto flex h-[calc(100dvh-2rem)] w-full max-w-6xl flex-col gap-3 overflow-hidden px-2 md:px-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-[#172033]">Calendario</h1>
          <p className="text-xs text-[#5f6775]">
            Turnos y número de reportes. Haz clic para ver las actividades.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#e2e6ee] bg-white px-3 py-1 text-xs font-medium text-[#344054]">
            {esRevisor ? "Vista global" : "Mis reportes"}
          </span>
          {esRevisor && supervisorOptions.length > 0 ? (
            <label className="flex items-center gap-2 text-xs font-medium text-[#5f6775]">
              Supervisor
              <select
                value={personaId}
                onChange={(event) => setPersonaId(event.target.value)}
                className="h-8 rounded-lg border border-[#e2e6ee] bg-white px-2.5 text-xs font-medium text-[#172033] outline-none focus:border-[#003373]"
              >
                <option value="todas">Todos</option>
                {supervisorOptions.map((persona) => (
                  <option key={persona.id} value={persona.id}>
                    {persona.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <SupervisorTurnoCalendar
          rows={filteredRows}
          initialYear={initialYear}
          initialMonth={initialMonth}
          todayKey={todayKey}
          showPersona={esRevisor}
          personas={personas}
          title="Calendario de reportes diarios"
          fitViewport
        />
      </div>
    </div>
  );
}
