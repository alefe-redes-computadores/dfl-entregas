import type {
  DaySchedule,
  HolidayOverride,
  Shift,
  StorePause,
} from '@/types';
import { firstValidTimestamp } from '@/lib/reports/time';

export const OPERATION_TIME_ZONE = 'America/Sao_Paulo';

// Fixed locale/timezone/options: reusing Intl formatters preserves exact date semantics.
// Do not allocate an ICU formatter per delivery, route or inventory movement.
const operationalDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: OPERATION_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const dateKey = (value: Date | string) =>
  operationalDateFormatter.format(new Date(value));

export const dateFromKey = (key: string) =>
  new Date(`${key}T12:00:00-03:00`);

export const validOperationalDateKey = (value?: string | null) =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));

export const routeOperationalDateKey = (route: {
  operational_date?: string;
  created_at?: string;
  started_at?: string;
  departure_time?: string;
  updated_at?: string;
}) => {
  if (validOperationalDateKey(route.operational_date)) return route.operational_date!;
  const legacy = firstValidTimestamp(
    route.created_at,
    route.started_at,
    route.departure_time,
    route.updated_at,
  );
  return legacy ? dateKey(legacy) : '';
};

export const shiftDateKey = (key: string, amount: number) => {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount, 12, 0, 0));
  return date.toISOString().slice(0, 10);
};

export const deliveryDate = (delivery: {
  created_at?: string;
  createdAt?: string;
}) =>
  firstValidTimestamp(delivery.created_at, delivery.createdAt)?.toISOString() ||
  '';

/** Only a consistent, explicit operational receipt stamp overrides the civil day.
 * Integrated Site orders retain their creation time; a linked route is projected separately. */
export function deliveryOperationalDateKey(delivery:{created_at?:string;createdAt?:string;source_system?:string;operational_shift_date?:string;operational_shift_opened_at?:string}):string{
 const created=firstValidTimestamp(delivery.created_at,delivery.createdAt);
 if(!created)return '';
 const opened=firstValidTimestamp(delivery.operational_shift_opened_at);
 if(delivery.source_system!=='dfl_site'&&opened&&validOperationalDateKey(delivery.operational_shift_date)&&dateKey(opened)===delivery.operational_shift_date&&opened.getTime()<=created.getTime())return delivery.operational_shift_date!;
 return dateKey(created);
}

export const routeDate = (route: {
  created_at?: string;
  started_at?: string;
  departure_time?: string;
}) =>
  firstValidTimestamp(
    route.created_at,
    route.started_at,
    route.departure_time,
  )?.toISOString() || '';

export const SYNTHETIC_OPERATIONAL_ROUTE_IDS = [
  'rota-site-aguardando-confirmacao',
  'rota-aguardando-vinculo',
  'rota-resgate-recuperada',
] as const;

export const isSyntheticOperationalRoute = (
  routeOrId: { id?: string } | string | null | undefined,
) => {
  const id =
    typeof routeOrId === 'string'
      ? routeOrId
      : routeOrId?.id;

  return SYNTHETIC_OPERATIONAL_ROUTE_IDS.includes(
    id as (typeof SYNTHETIC_OPERATIONAL_ROUTE_IDS)[number],
  );
};

export const routeStartedAt = (route: {
  id?: string;
  started_at?: string;
  departure_time?: string;
}) => {
  // Agrupadores da Home recebem departure_time apenas para pertencer ao dia.
  // Isso NÃO representa saída real para a rua.
  if (isSyntheticOperationalRoute(route)) return '';

  return (
    firstValidTimestamp(route.started_at, route.departure_time)?.toISOString() ||
    ''
  );
};

export const minutes = (time: string) => {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return -1;
  const value = Number(match[1]) * 60 + Number(match[2]);
  return Number(match[1]) < 24 && Number(match[2]) < 60 ? value : -1;
};

export const validShift = (shift: Shift) =>
  minutes(shift.start) >= 0 &&
  minutes(shift.end) >= 0 &&
  shift.start !== shift.end;

export function validateSchedule(day: DaySchedule): string | null {
  if (!day.active) return null;
  if (!day.shifts.length) return 'Adicione pelo menos um turno.';
  if (day.shifts.some((shift) => !validShift(shift))) {
    return 'Todo turno precisa ter início e término diferentes.';
  }

  const ranges = day.shifts
    .map((shift) => {
      const start = minutes(shift.start);
      let end = minutes(shift.end);
      if (end < start) end += 1440;
      return { start, end };
    })
    .sort((a, b) => a.start - b.start);

  for (let index = 1; index < ranges.length; index += 1) {
    if (ranges[index].start < ranges[index - 1].end) {
      return 'Existem turnos sobrepostos.';
    }
  }

  return null;
}

/** Data legada malformada nunca pode fechar ou quebrar a operação. */
export function isPausedOn(
  pauses: StorePause[] | undefined,
  key: string,
) {
  if (!validOperationalDateKey(key) || !Array.isArray(pauses)) return false;
  return pauses.some((pause) => {
    const start = typeof pause?.start_date === 'string' ? pause.start_date.slice(0, 10) : '';
    // Uma pausa de um dia pode vir de versões antigas sem end_date.
    const end = typeof pause?.end_date === 'string' && pause.end_date
      ? pause.end_date.slice(0, 10)
      : start;
    return validOperationalDateKey(start) && validOperationalDateKey(end) &&
      end >= start && key >= start && key <= end;
  });
}

function weekdayFromKey(key: string) {
  return new Date(`${key}T12:00:00Z`).getUTCDay();
}

export function operationalDaySchedule(
  key: string,
  schedule: Record<number, DaySchedule> | undefined,
  pauses: StorePause[] | undefined,
  holidaysOverrides?: Record<string, HolidayOverride>,
): DaySchedule | undefined {
  if (!schedule || isPausedOn(pauses, key)) return undefined;

  const holiday = holidaysOverrides?.[key];
  if (holiday) {
    return {
      active: holiday.active,
      shifts: holiday.shifts || [],
    };
  }

  return schedule[weekdayFromKey(key)];
}

const operationalClockFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: OPERATION_TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
function localParts(now: Date) {
  const parts = operationalClockFormatter.formatToParts(now);

  return {
    weekday: parts.find((part) => part.type === 'weekday')?.value || 'Sun',
    current:
      Number(parts.find((part) => part.type === 'hour')?.value) * 60 +
      Number(parts.find((part) => part.type === 'minute')?.value),
  };
}

export function isWithinSchedule(
  now: Date,
  schedule: Record<number, DaySchedule> | undefined,
  pauses: StorePause[] | undefined,
  holidaysOverrides?: Record<string, HolidayOverride>,
) {
  if (!schedule) return false;

  const key = dateKey(now);
  const { current } = localParts(now);
  const today = operationalDaySchedule(
    key,
    schedule,
    pauses,
    holidaysOverrides,
  );

  if (
    today?.active &&
    today.shifts.some((shift) => {
      const start = minutes(shift.start);
      const end = minutes(shift.end);
      return end > start
        ? current >= start && current < end
        : current >= start;
    })
  ) {
    return true;
  }

  const previousKey = shiftDateKey(key, -1);
  const previous = operationalDaySchedule(
    previousKey,
    schedule,
    pauses,
    holidaysOverrides,
  );

  return Boolean(
    previous?.active &&
      previous.shifts.some((shift) => {
        const start = minutes(shift.start);
        const end = minutes(shift.end);
        return end < start && current < end;
      }),
  );
}

function operationalDateTime(key: string, time: string) {
  return new Date(`${key}T${time}:00-03:00`);
}

export function nextOperationalClosingAt(
  now: Date,
  schedule: Record<number, DaySchedule> | undefined,
  pauses: StorePause[] | undefined,
  holidaysOverrides?: Record<string, HolidayOverride>,
) {
  if (!schedule) return null;

  const today = dateKey(now);
  const candidates: Date[] = [];

  for (let offset = -1; offset <= 2; offset += 1) {
    const key = shiftDateKey(today, offset);
    const day = operationalDaySchedule(
      key,
      schedule,
      pauses,
      holidaysOverrides,
    );
    if (!day?.active) continue;

    day.shifts.forEach((shift) => {
      if (!validShift(shift)) return;

      const start = operationalDateTime(key, shift.start);
      const endMinutes = minutes(shift.end);
      const startMinutes = minutes(shift.start);
      const endKey =
        endMinutes < startMinutes ? shiftDateKey(key, 1) : key;
      const end = operationalDateTime(endKey, shift.end);

      if (end.getTime() <= now.getTime()) return;

      // Se a operação já está dentro do turno, esta é a saída correta.
      // Se a rota foi aberta fora do horário, usa o próximo fechamento futuro.
      if (
        now.getTime() >= start.getTime() ||
        start.getTime() > now.getTime()
      ) {
        candidates.push(end);
      }
    });
  }

  if (!candidates.length) return null;
  return candidates.sort((a, b) => a.getTime() - b.getTime())[0];
}

/**
 * Helpers canônicos para telas operacionais.
 * Evitam cada página reinterpretar YYYY-MM-DD / America/Sao_Paulo.
 */
export function operationalDateFromKey(key: string): Date {
  return new Date(`${key}T12:00:00-03:00`);
}

export function shiftOperationalDateKey(
  key: string,
  amount: number,
): string {
  const value = operationalDateFromKey(key);
  value.setDate(value.getDate() + amount);
  return dateKey(value);
}

export function operationalDayLabel(
  key: string,
  now = new Date(),
): string {
  if (key === dateKey(now)) return 'Hoje';

  return operationalDateFromKey(key)
    .toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    })
    .replaceAll('.', '');
}
