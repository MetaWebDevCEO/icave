import { describe, expect, it } from "vitest";
import {
  actividadesDeArea,
  actividadesDeTipo,
  evidenceObjectName,
  groupReportes,
  isStoredEvidenceName,
} from "@/app/platform/actividades-diarias/catalogo-reporte";
import type { ActividadDiariaRow } from "@/app/platform/actividades-diarias/tipos";

function row(partial: Partial<ActividadDiariaRow>): ActividadDiariaRow {
  return {
    id: partial.id ?? "1",
    user_id: "user",
    user_email: null,
    fecha: partial.fecha ?? "2026-12-13",
    id_puesto: partial.id_puesto ?? 2,
    id_turno: partial.id_turno ?? 1,
    id_tipo: partial.id_tipo ?? 1,
    id_area: partial.id_area ?? 1,
    id_tipo_actividad: null,
    id_actividad: null,
    nombre_actividad: partial.nombre_actividad ?? "Check List SOS Muelle",
    puesto: partial.puesto ?? { nombre: "Supervisor" },
    turno: partial.turno ?? { nombre: "Matutino" },
    tipo: partial.tipo ?? { clave: "A", descripcion: null },
    area: partial.area ?? { nombre: "Muelle" },
    tipo_actividad: null,
    actividad: null,
    file_path: null,
    file_bucket: null,
    file_name: null,
    file_mime: null,
    created_at: null,
    updated_at: null,
  };
}

describe("catalogo del reporte diario", () => {
  it("lista las actividades del área y no usa tipo de actividad", () => {
    expect(actividadesDeArea("Muelle")).toContain("Check List SOS Muelle");
    expect(actividadesDeArea("CCI")).toContain("Platica de seguridad");
    expect(actividadesDeTipo("A")).toBeNull();
  });

  it("lista las actividades del tipo cuando el puesto no usa área", () => {
    expect(actividadesDeTipo("Patrullero")).toContain("Traslado a personal por tema Doping.");
    expect(actividadesDeTipo("Monitorista")).toContain("Monitoreo del condiciones del viento.");
    expect(actividadesDeTipo("Autorización IMOS")?.[0]).toMatch(/contenedores de exportacion/i);
    expect(actividadesDeTipo("Aperturas")).toHaveLength(8);
  });

  it("agrupa las capturas del mismo turno en un reporte", () => {
    const reportes = groupReportes([
      row({ id: "a", nombre_actividad: "VCR" }),
      row({ id: "b", nombre_actividad: "Check List SOS Muelle" }),
      row({
        id: "c",
        fecha: "2026-12-12",
        id_turno: 2,
        turno: { nombre: "Vespertino" },
        nombre_actividad: "Check List SOS Patio",
      }),
    ]);

    expect(reportes).toHaveLength(2);
    expect(reportes[0]?.actividades).toHaveLength(2);
    expect(reportes[0]?.turno).toBe("Matutino");
    expect(reportes[1]?.turno).toBe("Vespertino");
  });

  it("separa los reportes del mismo turno cuando pertenecen a distintos supervisores", () => {
    const reportes = groupReportes([
      { ...row({ id: "a" }), user_id: "sup-1", user_email: "ana.lopez@icave.mx" },
      { ...row({ id: "b" }), user_id: "sup-2", user_email: "carlos.ruiz@icave.mx" },
    ]);

    expect(reportes).toHaveLength(2);
    expect(reportes.map((item) => item.persona).sort()).toEqual(["Ana Lopez", "Carlos Ruiz"]);
  });

  it("acepta pdf, office e imagen como evidencia", () => {
    expect(evidenceObjectName("foto.jpg")).toBe("evidencia.jpg");
    expect(evidenceObjectName("reporte.pdf")).toBe("documento.pdf");
    expect(evidenceObjectName("tabla.xlsx")).toBe("evidencia.xlsx");
    expect(evidenceObjectName("virus.exe")).toBeNull();
    expect(isStoredEvidenceName("documento.pdf")).toBe(true);
    expect(isStoredEvidenceName("evidencia.docx")).toBe(true);
    expect(isStoredEvidenceName("../documento.pdf")).toBe(false);
  });
});
