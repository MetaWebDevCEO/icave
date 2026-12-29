import type { SidebarSection } from "@/app/platform/components/sidebar";
import { buildSections, type UserRole } from "@/lib/platform-roles";
import {
  ACTIVIDADES_MODULE_CONTEXT,
  buildActividadesSections,
} from "@/app/platform/actividades-diarias/sections";

/**
 * Normaliza el parámetro `?from=` recibido por una página (puede ser string,
 * string[] o undefined).
 */
export function normalizeModuleContext(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

/**
 * Secciones del sidebar según el módulo desde el que se llegó a la página.
 *
 * - `?from=actividades` → conserva el menú del módulo de Actividades diarias.
 * - cualquier otro valor → menú de la plataforma (gestión de actividades).
 *
 * Así, al abrir Chat, Reporte, Roles, Usuarios, Notificación o
 * Configuración desde el módulo de Actividades diarias, el usuario no "salta"
 * al menú de gestión de actividades. Matriz y el calendario de asignaciones
 * quedan solo en ese menú.
 */
export function sectionsForContext(
  role: UserRole,
  from?: string | null,
): SidebarSection[] {
  return from === ACTIVIDADES_MODULE_CONTEXT
    ? buildActividadesSections(role)
    : buildSections(role);
}
