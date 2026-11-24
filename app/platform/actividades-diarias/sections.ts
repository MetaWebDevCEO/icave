import type { SidebarSection } from "@/app/platform/components/sidebar";
import { buildSections, MURO_ROUTE, type UserRole } from "@/lib/platform-roles";

/**
 * Secciones del sidebar para el módulo de actividades diarias.
 * Supervisores: su dashboard y los formularios de captura.
 * Revisores: dashboard global y el listado de actividades de supervisores.
 *
 * Además se anexan las secciones compartidas "Herramientas" y "Setting"
 * (las mismas que usa el sidebar de gestión de actividades), reutilizando
 * sus rutas por rol para no duplicarlas.
 */
export function buildActividadesSections(role: UserRole): SidebarSection[] {
  const items =
    role === "revisor"
      ? [
          { title: "Muro", href: MURO_ROUTE },
          { title: "Dashboard", href: "/platform/actividades-diarias/dashboard" },
          { title: "Act. Supervisores", href: "/platform/actividades-diarias/supervisores" },
        ]
      : [
          { title: "Muro", href: MURO_ROUTE },
          { title: "Dashboard", href: "/platform/actividades-diarias/dashboard" },
          { title: "Actividades Diarias", href: "/platform/actividades-diarias" },
          { title: "Otras Actividades", href: "/platform/actividades-diarias/extraordinarias" },
          { title: "Mis envíos", href: "/platform/actividades-diarias/envios" },
        ];

  const shared = buildSections(role).filter(
    (section) => section.title === "Herramientas" || section.title === "Setting",
  );

  return [
    {
      title: "Actividades",
      items,
    },
    ...shared,
  ];
}
