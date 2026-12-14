import { describe, expect, it } from "vitest";
import { buildDashboardModel, esOtraActividad } from "@/app/platform/actividades-diarias/dashboard/dashboard-model";

const today = { y: 2026, m: 12, d: 14 };

describe("dashboard de reportes", () => {
  it("separa reportes, otras actividades y evidencia del mes", () => {
    const model = buildDashboardModel(
      [
        { fecha: "2026-12-02", file_path: "a.pdf", id_tipo_actividad: 1 },
        { fecha: "2026-12-02", file_path: null, categoria_actividad: "Otras actividades" },
        { fecha: "2026-11-03", file_path: "b.pdf", id_tipo_actividad: 1 },
        { fecha: "2026-11-04", file_path: null, id_tipo_actividad: 3 },
      ],
      today,
    );

    expect(model.kpis.total.value).toBe(2);
    expect(model.kpis.otras.value).toBe(1);
    expect(model.kpis.evidencia.value).toBe(1);
    expect(model.kpis.total.delta).toBe(0);
    expect(model.kpis.total.spark).toHaveLength(10);
    expect(esOtraActividad({ fecha: "2026-12-01", file_path: null, id_tipo_actividad: 3 })).toBe(true);
  });

  it("arma la serie anual con los doce meses y la semanal con siete días", () => {
    const model = buildDashboardModel(
      [{ fecha: "2026-06-10", file_path: null, tipo_actividad: { nombre: "Extraordinaria" } }],
      today,
    );

    expect(model.series.anual).toHaveLength(12);
    expect(model.series.anual[5]).toMatchObject({ label: "Jun", otras: 1, reportes: 0 });
    expect(model.series.semanal).toHaveLength(7);
    expect(model.series.mensual).toHaveLength(31);
    expect(model.series.mensual[1]).toMatchObject({ label: "2" });
  });
});
