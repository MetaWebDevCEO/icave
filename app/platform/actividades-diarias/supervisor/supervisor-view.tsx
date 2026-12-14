"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sileo } from "sileo";
import { createClient } from "@/utils/supabase/client";
import { maxSubmissionSizeBytes } from "@/lib/submission-files";
import {
  attachActividadDiariaPdf,
  saveActividadDiaria,
} from "@/app/platform/actividades-diarias/supervisor/actions";
import {
  ACTIVIDADES_BUCKET,
  type ActividadesCatalogos,
} from "@/app/platform/actividades-diarias/tipos";
import {
  AREAS_REPORTE,
  EVIDENCE_ACCEPT,
  actividadesDeArea,
  actividadesDeTipo,
  evidenceMime,
  evidenceObjectName,
  normalizarNombre,
  CATEGORIAS_EXTRAORDINARIAS,
  ordenTipo,
} from "@/app/platform/actividades-diarias/catalogo-reporte";
import { Upload } from "@/components/ui/icons";

const MAX_SIZE = maxSubmissionSizeBytes();
const inputClass =
  "h-10 w-full rounded-lg border border-[#d9dee7] bg-white px-3 text-sm text-[#141414] outline-none transition-colors placeholder:text-[#9aa1ad] focus:border-[#003373] focus:ring-2 focus:ring-[#003373]/15";
const labelClass = "text-sm font-medium text-[#2b2926]";

type Registrada = { nombre: string; detalle: string };

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const OTRAS = CATEGORIAS_EXTRAORDINARIAS.map((categoria) => {
  const items =
    categoria.actividades && categoria.actividades.length > 0
      ? categoria.actividades
      : categoria.subcategorias.length > 0
        ? categoria.subcategorias
        : [categoria.nombre];
  return { categoria: categoria.nombre, items };
});

export function SupervisorView({
  userId,
  catalogos,
}: {
  userId: string;
  catalogos: ActividadesCatalogos;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [fecha, setFecha] = useState(todayYmd());
  const [idPuesto, setIdPuesto] = useState("");
  const [idTurno, setIdTurno] = useState("");
  const [idTipo, setIdTipo] = useState("");
  const [idArea, setIdArea] = useState("");
  const [actividad, setActividad] = useState("");
  const [otra, setOtra] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [registradas, setRegistradas] = useState<Registrada[]>([]);

  const tipos = useMemo(
    () =>
      [...catalogos.tipos].sort((a, b) => {
        const labelA = a.descripcion?.trim() || a.clave;
        const labelB = b.descripcion?.trim() || b.clave;
        const rank = ordenTipo(labelA) - ordenTipo(labelB);
        return rank === 0 ? labelA.localeCompare(labelB, "es") : rank;
      }),
    [catalogos.tipos],
  );

  const tipoSeleccionado = tipos.find((tipo) => String(tipo.id_tipo) === idTipo);
  const tipoLabel = tipoSeleccionado?.descripcion?.trim() || tipoSeleccionado?.clave || "";
  const actividadesDelTipo = tipoLabel ? actividadesDeTipo(tipoLabel) : null;
  const usaArea = actividadesDelTipo === null;

  const areas = useMemo(
    () =>
      AREAS_REPORTE.flatMap((area) => {
        const match = catalogos.areas.find(
          (item) => normalizarNombre(item.nombre) === normalizarNombre(area.nombre),
        );
        return match ? [{ id: match.id_area, nombre: area.nombre }] : [];
      }),
    [catalogos.areas],
  );

  const areaSeleccionada = areas.find((area) => String(area.id) === idArea);
  const actividades = actividadesDelTipo ?? (areaSeleccionada ? actividadesDeArea(areaSeleccionada.nombre) : []);

  const handleFile = (list: FileList | null) => {
    const picked = list && list[0] ? list[0] : null;
    if (!picked) {
      setFile(null);
      return;
    }
    if (!evidenceObjectName(picked.name) || !evidenceMime(picked.name)) {
      sileo.error({
        title: "Archivo no permitido",
        description: "Usa JPG, PNG, Word, Excel, PowerPoint o PDF.",
      });
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (picked.size > MAX_SIZE) {
      sileo.error({
        title: "Archivo demasiado grande",
        description: `El límite es ${Math.round(MAX_SIZE / (1024 * 1024))} MB.`,
      });
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setFile(picked);
  };

  const registrar = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    if (!fecha || !idPuesto || !idTurno || !idTipo) {
      sileo.error({
        title: "Faltan datos del turno",
        description: "Completa fecha, turno, puesto y tipo.",
      });
      return;
    }
    if (usaArea && !idArea && !otra) {
      sileo.error({ title: "Falta el área", description: "Selecciona un área." });
      return;
    }
    if (!actividad && !otra) {
      sileo.error({
        title: "Falta la actividad",
        description: "Selecciona una actividad o una de otras actividades.",
      });
      return;
    }

    const otraParts = otra.split("||");
    const otraCategoria = otraParts[0] ?? "";
    const otraNombre = otraParts.slice(1).join("||");
    const origen = otra ? "otra" : usaArea ? "area" : "tipo";
    const nombre = otra ? otraNombre : actividad;

    setSubmitting(true);
    let toastId: string | null = null;
    try {
      toastId = sileo.show({
        type: "loading",
        title: "Guardando actividad",
        description: nombre,
        duration: null,
      });

      const fd = new FormData();
      fd.set("fecha", fecha);
      fd.set("id_puesto", idPuesto);
      fd.set("id_turno", idTurno);
      fd.set("id_tipo", idTipo);
      fd.set("id_area", otra ? "" : idArea);
      fd.set("origen", origen);
      fd.set("nombre_actividad", nombre);
      fd.set(
        "categoria_actividad",
        origen === "otra" ? "Otras actividades" : origen === "area" ? "Área" : "Tipo",
      );
      fd.set(
        "subcategoria_actividad",
        origen === "otra" ? otraCategoria : origen === "area" ? areaSeleccionada?.nombre ?? "" : tipoLabel,
      );

      const res = await saveActividadDiaria(fd);
      if (toastId) {
        sileo.dismiss(toastId);
        toastId = null;
      }
      if (!res.ok) {
        sileo.error({ title: "No se pudo guardar", description: res.error });
        return;
      }

      if (file) {
        const objectFile = evidenceObjectName(file.name);
        const mime = evidenceMime(file.name);
        if (!objectFile || !mime) {
          sileo.error({ title: "Archivo no permitido", description: "Elige otro formato de evidencia." });
          return;
        }
        toastId = sileo.show({
          type: "loading",
          title: "Subiendo evidencia",
          description: file.name,
          duration: null,
        });
        const objectPath = `${userId}/${res.id}/${objectFile}`;
        const { error: uploadError } = await createClient()
          .storage.from(ACTIVIDADES_BUCKET)
          .upload(objectPath, file, { contentType: mime, upsert: true });
        if (toastId) {
          sileo.dismiss(toastId);
          toastId = null;
        }
        if (uploadError) {
          sileo.error({
            title: "Actividad guardada, evidencia pendiente",
            description: uploadError.message,
          });
        } else {
          const attached = await attachActividadDiariaPdf(res.id, file.name);
          if (!attached.ok) {
            sileo.error({
              title: "Actividad guardada, evidencia pendiente",
              description: attached.error,
            });
          }
        }
      }

      setRegistradas((items) => [
        {
          nombre,
          detalle: origen === "otra" ? otraCategoria : areaSeleccionada?.nombre || tipoLabel,
        },
        ...items,
      ]);
      setActividad("");
      setOtra("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      sileo.success({
        title: "Actividad registrada",
        description: "Puedes seguir agregando actividades de este mismo turno.",
      });
      router.refresh();
    } catch (err) {
      if (toastId) sileo.dismiss(toastId);
      sileo.error({
        title: "Error",
        description: err instanceof Error ? err.message : "Error inesperado al guardar.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form id="form-actividad" className="grid gap-5" onSubmit={registrar}>
      <section className="grid gap-4 rounded-2xl border border-[#dce5f3] bg-[#f7f9fd] p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#003373]">
            Datos del turno
          </p>
          <p className="mt-0.5 text-xs text-[#5f6775]">
            Se conservan al registrar cada actividad para que puedas seguir en el mismo turno.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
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
              {catalogos.turnos.map((turno) => (
                <option key={turno.id_turno} value={turno.id_turno}>
                  {turno.nombre}
                </option>
              ))}
            </select>
          </div>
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
              {catalogos.puestos.map((puesto) => (
                <option key={puesto.id_puesto} value={puesto.id_puesto}>
                  {puesto.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="tipo">
              Tipo <span className="text-[#d64545]">*</span>
            </label>
            <select
              id="tipo"
              required
              value={idTipo}
              onChange={(e) => {
                setIdTipo(e.target.value);
                setIdArea("");
                setActividad("");
              }}
              className={inputClass}
            >
              <option value="">Selecciona un tipo…</option>
              {tipos.map((tipo) => (
                <option key={tipo.id_tipo} value={tipo.id_tipo}>
                  {tipo.descripcion?.trim() || tipo.clave}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="area">
              Área{usaArea && <span className="text-[#d64545]"> *</span>}
            </label>
            <select
              id="area"
              required={usaArea && !otra}
              disabled={!usaArea}
              value={usaArea ? idArea : ""}
              onChange={(e) => {
                setIdArea(e.target.value);
                setActividad("");
                setOtra("");
              }}
              className={`${inputClass} disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-[#9aa1ad]`}
            >
              <option value="">
                {usaArea ? "Selecciona un área…" : "No aplica para este tipo"}
              </option>
              {usaArea &&
                areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.nombre}
                  </option>
                ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label className={labelClass} htmlFor="actividad">
              Actividad{!otra && <span className="text-[#d64545]"> *</span>}
            </label>
            <select
              id="actividad"
              required={!otra}
              disabled={usaArea ? !idArea : !idTipo}
              value={actividad}
              onChange={(e) => {
                setActividad(e.target.value);
                setOtra("");
              }}
              className={`${inputClass} disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-[#9aa1ad]`}
            >
              <option value="">
                {usaArea && !idArea
                  ? "Selecciona primero un área…"
                  : actividades.length === 0
                    ? "No hay actividades para esta selección"
                    : "Selecciona una actividad…"}
              </option>
              {actividades.map((nombre) => (
                <option key={nombre} value={nombre}>
                  {nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <label className={labelClass} htmlFor="otras">
              Otras actividades
            </label>
            <select
              id="otras"
              value={otra}
              onChange={(e) => {
                setOtra(e.target.value);
                setActividad("");
              }}
              className={inputClass}
            >
              <option value="">Selecciona una actividad de este mismo turno…</option>
              {OTRAS.map((grupo) => (
                <optgroup key={grupo.categoria} label={grupo.categoria}>
                  {grupo.items.map((item) => (
                    <option key={`${grupo.categoria}-${item}`} value={`${grupo.categoria}||${item}`}>
                      {item}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="grid gap-2">
        <label className={labelClass}>Evidencia</label>
        <label className="group flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-[#d9dee7] bg-[#fafbfc] px-4 py-3 transition-colors hover:border-[#003373]/40 hover:bg-[#f4f7fc]">
          <input
            ref={fileRef}
            type="file"
            accept={EVIDENCE_ACCEPT}
            className="hidden"
            onChange={(e) => handleFile(e.target.files)}
          />
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eaf0fb] text-[#003373]">
            <Upload size={16} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-[#2b2926]">
              {file ? file.name : "Sube la evidencia de la actividad"}
            </span>
            <span className="block text-xs text-[#8b93a1]">
              {file
                ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
                : `JPG, Word, Excel, PowerPoint o PDF · máx. ${Math.round(MAX_SIZE / (1024 * 1024))} MB`}
            </span>
          </span>
        </label>
      </div>

      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#003373] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0A4A9E] disabled:cursor-not-allowed disabled:opacity-60"
        >
          Registrar actividad
        </button>
      </div>

      {registradas.length > 0 && (
        <section className="grid gap-2 rounded-2xl border border-[#e6e8ec] bg-white p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#003373]">
            Registradas en este turno
          </p>
          <ul className="grid gap-1.5">
            {registradas.map((item, index) => (
              <li key={`${item.nombre}-${index}`} className="text-sm text-[#253247]">
                <span className="font-medium">{item.nombre}</span>
                <span className="text-[#7c8595]"> · {item.detalle}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}
