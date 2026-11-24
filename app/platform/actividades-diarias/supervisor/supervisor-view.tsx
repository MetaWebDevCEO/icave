"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sileo } from "sileo";
import { createClient } from "@/utils/supabase/client";
import { maxSubmissionSizeBytes } from "@/lib/submission-files";
import { formatCalendarDateShort } from "@/lib/calendar-date";
import {
  attachActividadDiariaPdf,
  saveActividadDiaria,
} from "@/app/platform/actividades-diarias/supervisor/actions";
import {
  ACTIVIDADES_BUCKET,
  type ActividadesCatalogos,
} from "@/app/platform/actividades-diarias/tipos";
import { ActivityConfirmation } from "@/app/platform/actividades-diarias/activity-confirmation";
import { ChevronRight, Upload, X } from "@/components/ui/icons";

const MAX_SIZE = maxSubmissionSizeBytes();
const ACTIVIDAD_ORDER = [
  "A",
  "B",
  "C",
  "Patrullero",
  "Monitorista",
  "Aperturas",
  "Autorización IMOS",
];
const inputClass =
  "h-10 w-full rounded-lg border border-[#d9dee7] bg-white px-3 text-sm text-[#141414] outline-none transition-colors placeholder:text-[#9aa1ad] focus:border-[#003373] focus:ring-2 focus:ring-[#003373]/15";
const labelClass = "text-sm font-medium text-[#2b2926]";

type ActividadItem = {
  key: string;
  idTipoActividad: string;
  idActividad: string;
  file: File | null;
};

function normalizeActividadName(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("es");
}

const actividadOrder = new Map(
  ACTIVIDAD_ORDER.map((name, index) => [normalizeActividadName(name), index]),
);

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function emptyActividad(): ActividadItem {
  return { key: uid(), idTipoActividad: "", idActividad: "", file: null };
}

export function SupervisorView({
  userId,
  catalogos,
}: {
  userId: string;
  catalogos: ActividadesCatalogos;
}) {
  const router = useRouter();

  // Datos del turno (se capturan una sola vez)
  const [fecha, setFecha] = useState(todayYmd());
  const [idPuesto, setIdPuesto] = useState("");
  const [idTurno, setIdTurno] = useState("");
  const [idTipo, setIdTipo] = useState("");
  const [idArea, setIdArea] = useState("");

  // Lista de actividades del turno
  const [actividades, setActividades] = useState<ActividadItem[]>([emptyActividad()]);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<"form" | "confirm">("form");

  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const areasDisponibles = useMemo<Array<{ id_area: number | null; nombre: string }>>(() => {
    if (!idTipo) return [];
    const areasById = new Map(catalogos.areas.map((area) => [area.id_area, area]));

    return catalogos.tiposArea
      .filter((tipoArea) => String(tipoArea.id_tipo) === idTipo)
      .sort((a, b) => a.orden - b.orden)
      .flatMap((tipoArea) => {
        const area = areasById.get(tipoArea.id_area);
        return area ? [{ id_area: area.id_area, nombre: area.nombre }] : [];
      });
  }, [catalogos, idTipo]);

  const areaRequerida =
    idTipo !== "" && catalogos.tiposArea.some((tipoArea) => String(tipoArea.id_tipo) === idTipo);

  const actividadesDisponiblesPorTipo = useMemo(() => {
    if (!idTipo) return new Map<string, typeof catalogos.actividades>();
    const ids = new Set(
      catalogos.asignaciones
        .filter(
          (a) =>
            String(a.id_tipo) === idTipo &&
            (!idArea || String(a.id_area) === idArea),
        )
        .map((a) => a.id_actividad),
    );
    const byTipo = new Map<string, typeof catalogos.actividades>();
    for (const ta of catalogos.tiposActividad) {
      if (/extraordinaria/i.test(ta.nombre)) continue;
      const list = catalogos.actividades
        .filter(
          (a) =>
            ids.has(a.id_actividad) &&
            String(a.id_tipo_actividad) === String(ta.id_tipo_actividad),
        )
        .sort((a, b) => {
          const nameA = normalizeActividadName(a.nombre);
          const nameB = normalizeActividadName(b.nombre);
          const rankA = actividadOrder.get(nameA) ?? Number.MAX_SAFE_INTEGER;
          const rankB = actividadOrder.get(nameB) ?? Number.MAX_SAFE_INTEGER;
          return rankA === rankB
            ? a.nombre.localeCompare(b.nombre, "es")
            : rankA - rankB;
        });
      if (list.length > 0) byTipo.set(String(ta.id_tipo_actividad), list);
    }
    return byTipo;
  }, [catalogos, idTipo, idArea]);

  const setActividadField = (key: string, patch: Partial<ActividadItem>) => {
    setActividades((items) =>
      items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };

  const addActividad = () => {
    setActividades((items) => [...items, emptyActividad()]);
  };

  const removeActividad = (key: string) => {
    setActividades((items) =>
      items.length > 1 ? items.filter((item) => item.key !== key) : items,
    );
  };

  const handleFile = (key: string, list: FileList | null) => {
    const picked = list && list[0] ? list[0] : null;
    if (!picked) {
      setActividadField(key, { file: null });
      return;
    }
    const isPdf =
      picked.type === "application/pdf" || picked.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      sileo.error({ title: "Archivo inválido", description: "Solo se permiten archivos PDF." });
      const input = fileRefs.current[key];
      if (input) input.value = "";
      return;
    }
    if (picked.size > MAX_SIZE) {
      sileo.error({
        title: "Archivo demasiado grande",
        description: `El límite es ${Math.round(MAX_SIZE / (1024 * 1024))} MB.`,
      });
      const input = fileRefs.current[key];
      if (input) input.value = "";
      return;
    }
    setActividadField(key, { file: picked });
  };

  const resetForm = () => {
    setStep("form");
    setActividades([emptyActividad()]);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    if (!fecha) {
      sileo.error({ title: "Falta la fecha", description: "Selecciona la fecha." });
      return;
    }
    if (!idPuesto) {
      sileo.error({ title: "Falta el puesto", description: "Selecciona un puesto." });
      return;
    }
    if (!idTurno) {
      sileo.error({ title: "Falta el turno", description: "Selecciona un turno." });
      return;
    }
    if (!idTipo) {
      sileo.error({ title: "Falta el tipo", description: "Selecciona un tipo." });
      return;
    }

    for (let i = 0; i < actividades.length; i++) {
      const act = actividades[i];
      if (!act.idTipoActividad) {
        sileo.error({
          title: `Falta el tipo de actividad #${i + 1}`,
          description: "Selecciona una categoría de actividad.",
        });
        return;
      }
      if (!act.idActividad) {
        sileo.error({
          title: `Falta la actividad #${i + 1}`,
          description: "Selecciona una actividad.",
        });
        return;
      }
    }

    setStep("confirm");
  };

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    let toastId: string | null = null;

    try {
      let savedCount = 0;

      for (const act of actividades) {
        toastId = sileo.show({
          type: "loading",
          title: `Guardando actividad ${savedCount + 1} de ${actividades.length}`,
          description: act.file?.name,
          duration: null,
        });

        const fd = new FormData();
        fd.set("fecha", fecha);
        fd.set("id_puesto", idPuesto);
        fd.set("id_turno", idTurno);
        fd.set("id_tipo", idTipo);
        fd.set("id_area", idArea);
        fd.set("id_tipo_actividad", act.idTipoActividad);
        fd.set("id_actividad", act.idActividad);

        const res = await saveActividadDiaria(fd);

        if (toastId) {
          sileo.dismiss(toastId);
          toastId = null;
        }

        if (!res.ok) {
          sileo.error({ title: "No se pudo guardar", description: res.error });
          continue;
        }

        if (act.file) {
          toastId = sileo.show({
            type: "loading",
            title: "Subiendo PDF",
            description: act.file.name,
            duration: null,
          });

          const objectPath = `${userId}/${res.id}/documento.pdf`;
          const { error: uploadError } = await createClient()
            .storage.from(ACTIVIDADES_BUCKET)
            .upload(objectPath, act.file, { contentType: "application/pdf", upsert: true });
          if (uploadError) throw uploadError;

          const attached = await attachActividadDiariaPdf(res.id, act.file.name);
          if (toastId) {
            sileo.dismiss(toastId);
            toastId = null;
          }
          if (!attached.ok) {
            sileo.error({
              title: "Actividad guardada, PDF pendiente",
              description: attached.error,
            });
          }
        }

        savedCount++;
      }

      if (savedCount === actividades.length) {
        sileo.success({
          title: "Actividades guardadas",
          description: `Se guardaron ${savedCount} actividad${savedCount === 1 ? "" : "es"} correctamente.`,
        });
      } else {
        sileo.warning({
          title: "Guardado parcial",
          description: `Se guardaron ${savedCount} de ${actividades.length} actividades.`,
        });
      }

      resetForm();
      router.refresh();
    } catch (err) {
      if (toastId) sileo.dismiss(toastId);
      sileo.error({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Error inesperado al guardar.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "confirm") {
    const items = [
      { label: "Fecha", value: formatCalendarDateShort(fecha) },
      {
        label: "Puesto",
        value:
          catalogos.puestos.find((option) => String(option.id_puesto) === idPuesto)?.nombre ?? "—",
      },
      {
        label: "Turno",
        value:
          catalogos.turnos.find((option) => String(option.id_turno) === idTurno)?.nombre ?? "—",
      },
      {
        label: "Puesto de trabajo",
        value:
          catalogos.tipos.find((option) => String(option.id_tipo) === idTipo)?.descripcion?.trim() ||
          catalogos.tipos.find((option) => String(option.id_tipo) === idTipo)?.clave ||
          "—",
      },
      {
        label: "Área",
        value:
          catalogos.areas.find((option) => String(option.id_area) === idArea)?.nombre ||
          "No aplica",
      },
      ...actividades.flatMap((act, i) => [
        {
          label: `Actividad ${i + 1} · Tipo`,
          value:
            catalogos.tiposActividad.find(
              (option) => String(option.id_tipo_actividad) === act.idTipoActividad,
            )?.nombre ?? "—",
        },
        {
          label: `Actividad ${i + 1} · Nombre`,
          value:
            catalogos.actividades.find(
              (option) => String(option.id_actividad) === act.idActividad,
            )?.nombre ?? "—",
        },
        {
          label: `Actividad ${i + 1} · PDF`,
          value: act.file?.name ?? "Sin archivo adjunto",
        },
      ]),
    ];

    return (
      <ActivityConfirmation
        items={items}
        onBack={() => setStep("form")}
        onConfirm={handleConfirm}
        submitting={submitting}
      />
    );
  }

  return (
    <form id="form-actividad" className="grid gap-5" onSubmit={handleSubmit}>
      {/* DATOS DEL TURNO */}
      <section className="grid gap-4 rounded-2xl border border-[#dce5f3] bg-[#f7f9fd] p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#003373]">
            Datos del turno
          </p>
          <p className="mt-0.5 text-xs text-[#5f6775]">
            Se capturan una sola vez y se aplican a todas las actividades.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="puesto">
              Puesto <span className="text-[#d64545]">*</span>
            </label>
            <select
              id="puesto"
              required
              value={idPuesto}
              onChange={(e) => setIdPuesto(e.target.value)}
              className={inputClass}
            >
              <option value="">Selecciona un puesto…</option>
              {catalogos.puestos.map((p) => (
                <option key={p.id_puesto} value={p.id_puesto}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="turno">
              Turno <span className="text-[#d64545]">*</span>
            </label>
            <select
              id="turno"
              required
              value={idTurno}
              onChange={(e) => setIdTurno(e.target.value)}
              className={inputClass}
            >
              <option value="">Selecciona un turno…</option>
              {catalogos.turnos.map((t) => (
                <option key={t.id_turno} value={t.id_turno}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="tipo">
              Puesto de Trabajo <span className="text-[#d64545]">*</span>
            </label>
            <select
              id="tipo"
              required
              value={idTipo}
              onChange={(e) => {
                setIdTipo(e.target.value);
                setIdArea("");
                setActividades((items) =>
                  items.map((it) => ({ ...it, idTipoActividad: "", idActividad: "" })),
                );
              }}
              className={inputClass}
            >
              <option value="">Selecciona un tipo…</option>
              {catalogos.tipos.map((t) => (
                <option key={t.id_tipo} value={t.id_tipo}>
                  {t.descripcion?.trim() || t.clave}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="area">
              Área{areaRequerida && <span className="text-[#d64545]"> *</span>}
            </label>
            <select
              id="area"
              required={areaRequerida}
              disabled={!idTipo}
              value={idArea}
              onChange={(e) => {
                setIdArea(e.target.value);
                setActividades((items) =>
                  items.map((it) => ({ ...it, idTipoActividad: "", idActividad: "" })),
                );
              }}
              className={`${inputClass} disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-[#9aa1ad]`}
            >
              <option value="">
                {!idTipo
                  ? "Selecciona primero un tipo…"
                  : areasDisponibles.length === 0
                    ? "No hay áreas configuradas para este tipo"
                    : "Selecciona un área…"}
              </option>
              {areasDisponibles.map((area) => (
                <option key={area.id_area ?? "null"} value={area.id_area ?? ""}>
                  {area.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="fecha">
              Fecha <span className="text-[#d64545]">*</span>
            </label>
            <input
              id="fecha"
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      {/* ACTIVIDADES DEL TURNO */}
      <section className="grid gap-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#003373]">
              Actividades del turno
            </p>
            <p className="mt-0.5 text-xs text-[#5f6775]">
              Agrega una o varias actividades realizadas en este turno.
            </p>
          </div>
          <button
            type="button"
            onClick={addActividad}
            disabled={submitting}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#003373]/25 bg-white px-3 text-xs font-semibold text-[#003373] transition hover:bg-[#f4f7fc] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
              <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            Agregar actividad
          </button>
        </div>

        {actividades.map((act, index) => {
          const opciones = actividadesDisponiblesPorTipo.get(act.idTipoActividad) ?? [];
          return (
            <div
              key={act.key}
              className="grid gap-4 rounded-2xl border border-[#e6e8ec] bg-white p-4"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF0FB] px-2.5 py-1 text-xs font-semibold text-[#003373]">
                  Actividad {index + 1}
                </span>
                {actividades.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeActividad(act.key)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#8b93a1] transition hover:bg-[#fdf2f2] hover:text-[#d64545]"
                    aria-label="Quitar actividad"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <label className={labelClass} htmlFor={`tipo-act-${act.key}`}>
                    Tipo de actividad <span className="text-[#d64545]">*</span>
                  </label>
                  <select
                    id={`tipo-act-${act.key}`}
                    required
                    value={act.idTipoActividad}
                    onChange={(e) =>
                      setActividadField(act.key, {
                        idTipoActividad: e.target.value,
                        idActividad: "",
                      })
                    }
                    className={inputClass}
                  >
                    <option value="">Selecciona un tipo de actividad…</option>
                    {Array.from(actividadesDisponiblesPorTipo.keys()).map((idTipoAct) => {
                      const ta = catalogos.tiposActividad.find(
                        (t) => String(t.id_tipo_actividad) === idTipoAct,
                      );
                      return (
                        <option key={idTipoAct} value={idTipoAct}>
                          {ta?.nombre}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="grid gap-2">
                  <label className={labelClass} htmlFor={`act-${act.key}`}>
                    Actividad <span className="text-[#d64545]">*</span>
                  </label>
                  <select
                    id={`act-${act.key}`}
                    required
                    disabled={!act.idTipoActividad}
                    value={act.idActividad}
                    onChange={(e) => setActividadField(act.key, { idActividad: e.target.value })}
                    className={`${inputClass} disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-[#9aa1ad]`}
                  >
                    <option value="">
                      {!act.idTipoActividad
                        ? "Selecciona primero un tipo…"
                        : opciones.length === 0
                          ? "No hay actividades para esta combinación"
                          : "Selecciona una actividad…"}
                    </option>
                    {opciones.map((a) => (
                      <option key={a.id_actividad} value={a.id_actividad}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-2">
                <label className={labelClass}>Adjunto (PDF)</label>
                <label className="group flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-[#d9dee7] bg-[#fafbfc] px-4 py-3 transition-colors hover:border-[#003373]/40 hover:bg-[#f4f7fc]">
                  <input
                    ref={(el) => {
                      fileRefs.current[act.key] = el;
                    }}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => handleFile(act.key, e.target.files)}
                  />
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eaf0fb] text-[#003373]">
                    <Upload size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-[#2b2926]">
                      {act.file ? act.file.name : "Selecciona un archivo PDF"}
                    </span>
                    <span className="block text-xs text-[#8b93a1]">
                      {act.file
                        ? `${(act.file.size / (1024 * 1024)).toFixed(2)} MB`
                        : `Opcional · máx. ${Math.round(MAX_SIZE / (1024 * 1024))} MB`}
                    </span>
                  </span>
                </label>
              </div>
            </div>
          );
        })}
      </section>

      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#003373] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0A4A9E] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ChevronRight size={16} />
          Continuar a confirmar
        </button>
      </div>
    </form>
  );
}
