export const DAY_NAMES_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

export const DAY_SHORT_ES = [
  'Dom',
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
] as const;

// Orden semanal operativo habitual (Lunes a Domingo)
export const WEEK_DAYS_ORDERED = [1, 2, 3, 4, 5, 6, 0] as const;

const AR_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * Convierte "HH:mm" a minutos desde medianoche (0..1439).
 */
export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Normaliza un rango [startMin, endMin] soportando cruce de medianoche.
 */
export function normalizeMinuteRange(startTime: string, endTime: string): {
  startMin: number;
  endMin: number;
} {
  const startMin = timeToMinutes(startTime);
  let endMin = timeToMinutes(endTime);
  if (endMin <= startMin) {
    endMin += 24 * 60;
  }
  return { startMin, endMin };
}

/**
 * Verifica si dos intervalos [startA, endA) y [startB, endB) se solapan.
 */
export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && endA > startB;
}

/**
 * Verifica si un slot dado en minutos del día se solapa con una clase.
 */
export function doesSlotMinutesOverlapClass(
  slotStartMin: number,
  slotEndMin: number,
  clubClass: { startTime: string; endTime: string }
): boolean {
  const { startMin, endMin } = normalizeMinuteRange(clubClass.startTime, clubClass.endTime);
  return intervalsOverlap(slotStartMin, slotEndMin, startMin, endMin);
}

/**
 * Obtiene día de semana y minutos desde medianoche en horario Argentina (-03:00).
 */
export function getArgentinaParts(date: Date): {
  dateStr: string;
  dayOfWeek: number;
  minutesFromMidnight: number;
  timeStr: string;
} {
  const shifted = new Date(date.getTime() - AR_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hours = shifted.getUTCHours();
  const mins = shifted.getUTCMinutes();
  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek: shifted.getUTCDay(),
    minutesFromMidnight: hours * 60 + mins,
    timeStr: `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`,
  };
}

/**
 * Verifica si un turno puntual [startTime, endTime] se solapa con una clase semanal
 * (respetando horario -03:00 y cruce de medianoche si lo hubiera).
 */
export function doesDateTimeOverlapClass(
  startTime: Date,
  endTime: Date,
  clubClass: { dayOfWeek: number; startTime: string; endTime: string }
): boolean {
  const startParts = getArgentinaParts(startTime);
  const durationMin = Math.max(1, Math.round((endTime.getTime() - startTime.getTime()) / 60_000));
  const { startMin, endMin } = normalizeMinuteRange(clubClass.startTime, clubClass.endTime);

  // Caso principal: la reserva empieza el mismo día de la semana que la clase
  if (startParts.dayOfWeek === clubClass.dayOfWeek) {
    if (
      intervalsOverlap(
        startParts.minutesFromMidnight,
        startParts.minutesFromMidnight + durationMin,
        startMin,
        endMin
      )
    ) {
      return true;
    }
  }

  // Caso borde: la clase del día anterior cruza medianoche hacia el día de la reserva
  const prevDayOfWeek = (startParts.dayOfWeek + 6) % 7;
  if (prevDayOfWeek === clubClass.dayOfWeek && endMin > 24 * 60) {
    const overflowStart = 0;
    const overflowEnd = endMin - 24 * 60;
    if (
      intervalsOverlap(
        startParts.minutesFromMidnight,
        startParts.minutesFromMidnight + durationMin,
        overflowStart,
        overflowEnd
      )
    ) {
      return true;
    }
  }

  return false;
}
