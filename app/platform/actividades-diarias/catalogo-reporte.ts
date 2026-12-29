import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";

export type AreaReporte = {
  nombre: string;
  actividades: string[];
};

/** Áreas del reporte diario y las actividades que cuelgan de cada una. */
export const AREAS_REPORTE: AreaReporte[] = [
  {
    nombre: "Muelle",
    actividades: [
      "Check List SOS Muelle",
      "VCR",
      "Platica de seguridad preoperativa",
      "Platica de Seguridad durante la operación.",
      "Inspección de trinca / Destrinca",
      "Revisión de Twistlock Station",
      "Supervisión de descarga de mercancía Break Bulk",
      "Atencion a Visita Comercial",
    ],
  },
  {
    nombre: "Mantenimiento",
    actividades: [
      "Check List SOS Mantenimiento",
      "Autorización de permiso de trabajo de riesgo",
      "Platica de seguridad",
      "Supervisión de Maniobra de cambio de cable de acero QC / RTG",
      "Supervisión de Maniobra inspección de cable de acero QC / RTG",
      "Supervisión de maniobra cambio de motor diesel en RTG",
    ],
  },
  {
    nombre: "Contratistas",
    actividades: [
      "Check List SOS Contratistas",
      "Autorización de permiso de trabajo de riesgo",
      "Platica de seguridad con contratistas.",
    ],
  },
  {
    nombre: "Patio",
    actividades: [
      "Check List SOS Patio",
      "Autorización de permiso de invasión a zona restringida",
      "Retroalimentación y levantamiento de sanción a operador RTG.",
      "Platica de Seguridad preoperativa con operadores RTG.",
    ],
  },
  {
    nombre: "Previos",
    actividades: [
      "Check List SOS Previos",
      "Seguimiento de aperturas de contenedores peligrosos",
      "Platica de seguridad preoperativa",
      "Supervisión de desconsolidación de saquería",
    ],
  },
  {
    nombre: "Almacén CFS",
    actividades: [
      "Check List SOS Almacén CFS",
      "Seguimiento de aperturas de contenedores peligrosos",
      "Platica de seguridad preoperativa",
      "Autorización de permiso de trabajo de riesgo",
      "Seguimiento a cargadura de mercancía sobredimensionada",
      "Seguimiento a protocolo de desconsolidación de Nitrocelulosa",
    ],
  },
  {
    nombre: "Vacios",
    actividades: [
      "Check List SOS Vacios",
      "Platica de seguridad preoperativa",
      "Supervisión de Revisión de Contenedores Vacios en la ZAL",
    ],
  },
  {
    nombre: "CCI",
    actividades: [
      "Check List SOS CCI",
      "Platica de seguridad",
      "Autorización de permiso de trabajo de riesgo",
    ],
  },
  {
    nombre: "Control Aduanero",
    actividades: [
      "Check List SOS Control aduanero",
      "Platica de seguridad preoperativa",
      "Supervisión de actividades de destrucción de mercancías en abandono",
    ],
  },
  {
    nombre: "Almacén de Partes",
    actividades: [
      "Check List SOS Almacén de Partes",
      "Supervisión de carga de gas a equipo montacargas.",
      "Supervisión de carga de combustible a equipo portuario en estación diesel.",
      "Supervisión de carga de combustible a equipo RTG",
    ],
  },
];

/** Tipos cuyo desplegable de actividad sale del puesto, no del área. */
export const ACTIVIDADES_POR_TIPO: { clave: string; actividades: string[] }[] = [
  {
    clave: "Autorización IMOS",
    actividades: [
      "Autorización de contenedores de exportacion con mercancía peligrosa",
      "Autorización de mercancía peligrosa de exportacion.",
      "Contestación de Multiimos",
      "Levantamiento de sanción a operadores SPF y aplicación de bloqueo en CTS",
      "Revisión de HDS de contenedores peligrosos en CFS Y Previos",
    ],
  },
  {
    clave: "Aperturas",
    actividades: [
      "Apertura de contenedores peligrosos en previos",
      "Apertura de contenedores peligrosos en Almacén CFS.",
      "Realización del listado de contenedores peligrosos programados para servicio en previos y Almacén CFS",
      "Revisión de layout de contenedores peligrosos programados en Previos.",
      "Revisión de layout de contenedores peligrosos programados en Almacén CFS",
      "Autorización de permiso de fumigación de contenedores.",
      "Realización de protocolo de desconsolidación de contenedores con Aerosoles",
      "Realizacion de protocolo de desconsolidación de contenedores con Nitrocelulosa.",
    ],
  },
  {
    clave: "Patrullero",
    actividades: [
      "Autorización de permiso de invasión a zona restringida",
      "Retroalimentación y levantamiento de sanción a operador RTG.",
      "Autorización de permiso de trabajo de riesgo.",
      "Atencion a Visitas comerciales (Equipo de Seguridad, Colocación de delimitación).",
      "Carga de combustible de vehículos utilitarios.",
      "Traslado de personal por lesión o enfermedad general en vehículo de emergencia (Ambulancia).",
      "Traslado a personal por tema Doping.",
      "Traslado de personal por enfermedad general en vehículo utilitario.",
    ],
  },
  {
    clave: "Monitorista",
    actividades: [
      "Reporte de alertas generadas en el turno.",
      "Monitoreo del condiciones del viento.",
    ],
  },
  {
    clave: "Encargado de brigada de emergencia",
    actividades: [
      "Revisión de unidades",
      "Revisión de Sistema Contraincendios en áreas de Riesgo",
      "Estatus de los Sistemas Contraincendios",
      "Revisión de equipo Critico (ERA, Trajes de Bombero, etc).",
      "Pruebas al Sistema de detección de incendios.",
      "Pruebas al Sistema Fijo Contraincendios.",
      "Condiciones inseguras detectadas.",
    ],
  },
];

export const TIPOS_NUEVOS = ["Central", "Encargado de brigada de emergencia"];

/**
 * Categorías de otras actividades (el módulo de actividades extraordinarias).
 * Si no hay subcategoría ni lista propia, la categoría es la actividad.
 */
export const CATEGORIAS_EXTRAORDINARIAS: {
  nombre: string;
  subcategorias: string[];
  actividades?: string[];
}[] = [
  {
    nombre: "Atención a Incidentes",
    subcategorias: ["INCIDENTE PERSONAL", "INCIDENTE MATERIAL"],
  },
  {
    nombre: "Atención de Emergencias",
    subcategorias: [
      "CONATO DE INCENDIO",
      "ATENCION A DERRAME",
      "SISMO",
      "RESCATE ACUATICO",
      "TRASLADO DE LESIONADO",
      "TRASLADO POR ENFERMEDAD GENERAL",
    ],
  },
  { nombre: "Actos Inseguros Detectados", subcategorias: [] },
  { nombre: "Condición Insegura Detectada", subcategorias: [] },
  { nombre: "Actividades referente al Clima", subcategorias: [] },
  { nombre: "Reporte de Riesgo", subcategorias: [] },
  {
    nombre: "Capacitación",
    subcategorias: ["CAPACITACION", "CAPACITACION A BRIGADAS", "CAPACITACION EN LINEA"],
  },
  { nombre: "Actividades de Mejora", subcategorias: [] },
  {
    nombre: "Actividades Varias",
    subcategorias: [],
    actividades: [
      "Surtir dispensadores shampoo/ gel antibacterial",
      "Checar niveles de los vehículos utilitarios",
      "Carga de combustible en vehículos del departamento",
      "Retiro/Recepción de extintores para recarga",
      "Entrega de Equipo de protección personal para visitas.",
      "Apoyo de guía a visitas en la TEC",
      "Colocación / Retiro de barreras para visita.",
      "Lavado de vehículos del área.",
    ],
  },
];

const TIPO_ORDER = [
  "a",
  "b",
  "c",
  "central",
  "encargado de brigada de emergencia",
  "autorizacion imos",
  "aperturas",
  "patrullero",
  "monitorista",
];

export function normalizarNombre(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("es");
}

export function actividadesDeArea(nombre: string) {
  const key = normalizarNombre(nombre);
  return AREAS_REPORTE.find((area) => normalizarNombre(area.nombre) === key)?.actividades ?? [];
}

/** Actividades del tipo cuando el puesto no usa área. `null` si el tipo sí usa área. */
export function actividadesDeTipo(clave: string) {
  const key = normalizarNombre(clave);
  const match = ACTIVIDADES_POR_TIPO.find((tipo) => normalizarNombre(tipo.clave) === key);
  return match ? match.actividades : null;
}

export function ordenTipo(clave: string) {
  const rank = TIPO_ORDER.indexOf(normalizarNombre(clave));
  return rank === -1 ? TIPO_ORDER.length : rank;
}

export const EVIDENCE_MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const EVIDENCE_ACCEPT = Object.keys(EVIDENCE_MIME_BY_EXT)
  .map((ext) => `.${ext}`)
  .concat(Object.values(EVIDENCE_MIME_BY_EXT))
  .join(",");

export function evidenceExtension(fileName: string) {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  const ext = match?.[1]?.toLowerCase() ?? "";
  return ext in EVIDENCE_MIME_BY_EXT ? ext : null;
}

/** Nombre del objeto en el bucket. Los PDF conservan la ruta histórica. */
export function evidenceObjectName(fileName: string) {
  const ext = evidenceExtension(fileName);
  if (!ext) return null;
  if (ext === "pdf") return "documento.pdf";
  return `evidencia.${ext}`;
}

export function evidenceMime(fileName: string) {
  const ext = evidenceExtension(fileName);
  return ext ? EVIDENCE_MIME_BY_EXT[ext] : null;
}

export function isStoredEvidenceName(name: string) {
  if (name === "documento.pdf") return true;
  if (!name.startsWith("evidencia.")) return false;
  return evidenceObjectName(`archivo.${name.slice("evidencia.".length)}`) === name;
}

export type ReporteDiario = {
  key: string;
  fecha: string | null;
  turno: string;
  puesto: string;
  tipo: string;
  userId: string;
  persona: string;
  actividades: ActividadDiariaRow[];
};

export function personaVisible(row: Pick<ActividadDiariaRow, "user_email">): string {
  const email = (row.user_email ?? "").trim();
  if (!email) return "Supervisor";
  const words = email.split("@")[0]?.split(/[._-]+/).filter(Boolean) ?? [];
  if (words.length === 0) return email;
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

export function nombreActividadVisible(row: ActividadDiariaRow) {
  return (
    row.nombre_actividad?.trim() ||
    row.actividad?.nombre?.trim() ||
    row.subcategoria_actividad?.trim() ||
    row.categoria_actividad?.trim() ||
    "Actividad registrada"
  );
}

export function tipoVisible(row: ActividadDiariaRow) {
  return row.tipo?.descripcion?.trim() || row.tipo?.clave?.trim() || "Tipo sin especificar";
}

/** Agrupa capturas del mismo día y turno en un solo reporte. */
export function groupReportes(rows: ActividadDiariaRow[]): ReporteDiario[] {
  const groups = new Map<string, ReporteDiario>();

  for (const row of rows) {
    const key = [
      row.user_id ?? "",
      row.fecha ?? "",
      row.id_turno ?? "",
      row.id_puesto ?? "",
      row.id_tipo ?? "",
    ].join("|");
    const current = groups.get(key);
    if (current) {
      current.actividades.push(row);
      continue;
    }
    groups.set(key, {
      key,
      fecha: row.fecha,
      turno: row.turno?.nombre?.trim() || "Turno sin especificar",
      puesto: row.puesto?.nombre?.trim() || "Puesto sin especificar",
      tipo: tipoVisible(row),
      userId: row.user_id,
      persona: personaVisible(row),
      actividades: [row],
    });
  }

  return Array.from(groups.values());
}
