export type TurnoContextData = {
  fecha?: string;
  idPuesto?: string;
  idTurno?: string;
  idTipo?: string;
  idArea?: string;
};

function storageKey(userId: string) {
  return `icave_turno_context_${userId}`;
}

export function saveTurnoContext(userId: string, data: TurnoContextData) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(data));
  } catch {
    /* ignore storage quota / private mode */
  }
}

export function loadTurnoContext(userId: string): TurnoContextData | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TurnoContextData;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
