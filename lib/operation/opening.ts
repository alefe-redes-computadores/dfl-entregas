import { dateKey, operationalDaySchedule } from '@/lib/operational-time';
import type { DaySchedule, HolidayOverride, StorePause } from '@/types';

type Calendar = { schedule?: Record<number, DaySchedule>; pauses?: StorePause[]; holidaysOverrides?: Record<string, HolidayOverride> };

export const hourLabel = (time: string) => { const [h, m] = time.split(':'); return `${Number(h)}h${m && m !== '00' ? m : ''}`; };
const clockOf = (now: number) => new Date(now).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const noon = (key: string) => Date.parse(`${key}T12:00:00-03:00`);
const dayMonth = (key: string) => `${key.slice(8)}/${key.slice(5, 7)}`;

/** Próxima abertura pela programação cadastrada, contada da data consultada (nunca antes de agora),
 * até duas semanas à frente. Sem cadastro, não se inventa. */
export function nextOpeningFrom(calendar: Calendar, now: number, selectedKey: string) {
  const today = dateKey(new Date(now)), clock = clockOf(now);
  const start = selectedKey > today ? selectedKey : today;
  for (let ahead = 0; ahead <= 14; ahead++) {
    const date = new Date(noon(start) + ahead * 86_400_000), key = dateKey(date);
    const schedule = operationalDaySchedule(key, calendar.schedule, calendar.pauses, calendar.holidaysOverrides);
    const shift = schedule?.active ? schedule.shifts?.find(item => key > today || item.start > clock) : undefined;
    if (!shift) continue;
    const days = Math.round((noon(key) - noon(today)) / 86_400_000);
    const weekday = date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long' }).replace(/^./, c => c.toUpperCase());
    const day = days === 0 ? 'Hoje' : days === 1 ? 'Amanhã' : days < 7 ? weekday : `${weekday}, ${dayMonth(key)},`;
    const at = (time: string) => Date.parse(`${key}T${time}:00-03:00`);
    const from = at(shift.start), to = at(shift.end || shift.start);
    return { key, label: `${day} às ${hourLabel(shift.start)}`, from, to: to > from ? to : to + 86_400_000 };
  }
  return null;
}

/** Programação de um dia (hoje ou futuro) em uma frase, para a data que está sendo consultada. */
export function dayProgram(calendar: Calendar, key: string) {
  if (!calendar.schedule) return { active: false, text: 'Horários da loja ainda não cadastrados' };
  const schedule = operationalDaySchedule(key, calendar.schedule, calendar.pauses, calendar.holidaysOverrides);
  if (schedule?.active && schedule.shifts?.length) {
    return { active: true, text: schedule.shifts.map(shift => `${hourLabel(shift.start)}${shift.end ? ` às ${hourLabel(shift.end)}` : ''}`).join(' e ') };
  }
  return { active: false, text: calendar.holidaysOverrides?.[key] ? 'Sem atendimento: exceção do calendário' : 'Sem atendimento neste dia' };
}
