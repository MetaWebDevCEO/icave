import type { SidebarSection } from "@/app/platform/components/sidebar";
import { buildSections, MURO_ROUTE, type UserRole } from "@/lib/platform-roles";

/**
 * Valor del parámetro `?from=` que marca que el usuario navega desde este
 * módulo. Las páginas compartidas (Chat, Reporte, Roles, Usuarios,
 * Notificación, Configuración) lo usan para conservar el sidebar del
 * módulo en lugar del de la plataforma.
 */
export const ACTIVIDADES_MODULE_CONTEXT = "actividades";

/**
 * Secciones del sidebar para el módulo de actividades diarias.
 * Supervisores: su dashboard, formularios de captura y calendario de reportes.
 * Revisores: dashboard global, listado de supervisores y calendario de reportes.
 *
 * Además se anexan las secciones compartidas "Herramientas" y "Setting"
 * (las mismas que usa el sidebar de gestión de actividades), reutilizando
 * sus rutas por rol para no duplicarlas.
 */
export function buildActividadesSections(role: UserRole): SidebarSection[] {
  const items =
    role === "revisor"
      ? [
          { title: "Dashboard", href: "/platform/actividades-diarias/dashboard" },
          { title: "Muro", href: MURO_ROUTE },
          { title: "Act. Supervisores", href: "/platform/actividades-diarias/supervisores" },
          { title: "Calendario", href: "/platform/actividades-diarias/calendario" },
        ]
      : [
          { title: "Dashboard", href: "/platform/actividades-diarias/dashboard" },
          { title: "Muro", href: MURO_ROUTE },
          { title: "Reporte Diario de Actividades", href: "/platform/actividades-diarias" },
          { title: "Otras Actividades", href: "/platform/actividades-diarias/extraordinarias" },
          { title: "Mis envíos", href: "/platform/actividades-diarias/envios" },
          { title: "Calendario", href: "/platform/actividades-diarias/calendario" },
        ];

  // Anexamos las secciones compartidas "Herramientas" y "Setting" reutilizando
  // las rutas por rol de la plataforma, pero marcando `?from=actividades` para
  // que esas páginas conserven este menú en lugar del de gestión de actividades.
  // Matriz y el calendario de asignaciones quedan solo en gestión de actividades.
  const shared = buildSections(role)
    .filter((section) => section.title === "Herramientas" || section.title === "Setting")
    .map((section) => ({
      ...section,
      items: section.items
        .filter(
          (item) =>
            !item.href.startsWith("/platform/documentos") &&
            !item.href.startsWith("/platform/planificador"),
        )
        .map((item) => ({
          ...item,
          href: `${item.href}?from=${ACTIVIDADES_MODULE_CONTEXT}`,
        })),
    }));

  return [
    {
      title: "Actividades",
      items,
    },
    ...shared,
  ];
}
