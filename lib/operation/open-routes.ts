/**
 * Fonte única de "rotas abertas". As telas mostram o dia operacional; o que ficou
 * aberto em outros dias é declarado à parte, nunca escondido nem somado sem avisar.
 */
import { isSyntheticOperationalRoute, routeOperationalDateKey } from '@/lib/operational-time';
import type { Route } from '@/types';

export function splitOpenRoutes(routes: Route[], dateKey: string) {
  const open = routes.filter(route => route.status === 'aberta' && !isSyntheticOperationalRoute(route.id));
  const onDate = open.filter(route => routeOperationalDateKey(route) === dateKey);
  const earlier = open
    .filter(route => routeOperationalDateKey(route) < dateKey)
    .sort((a, b) => routeOperationalDateKey(a).localeCompare(routeOperationalDateKey(b)));
  return { all: open, onDate, earlier, oldestDateKey: earlier.length ? routeOperationalDateKey(earlier[0]) : null };
}

export const openRoutesLabel = (today: number, earlier: number) => {
  const parts = [today ? `${today} ${today === 1 ? 'aberta' : 'abertas'} hoje` : '', earlier ? `${earlier} de dias anteriores` : ''];
  return parts.filter(Boolean).join(' · ') || 'Livre agora';
};
