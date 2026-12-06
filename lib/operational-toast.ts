import { Capacitor } from '@capacitor/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { toast as sonnerToast } from 'sonner';

type ToastData = Parameters<typeof sonnerToast.success>[1];
type ToastMessage = Parameters<typeof sonnerToast.success>[0];

const stableId = (kind: string, message: ToastMessage, data?: ToastData) =>
  data?.id ?? `dfl-toast:${kind}:${typeof message === 'string' ? message : 'content'}`;

const pulse = (type: NotificationType) => {
  if (!Capacitor.isNativePlatform()) return;
  void Haptics.notification({ type }).catch(() => undefined);
};

const lastPulse=new Map<string,number>();
const feedback = (
  kind: string,
  type: NotificationType,
  method: typeof sonnerToast.success,
) => (message: ToastMessage, data?: ToastData) => {
  const id=stableId(kind,message,data),key=kind+':'+String(id),now=Date.now();
  for(const [old,at] of lastPulse)if(now-at>1800)lastPulse.delete(old);
  if(!lastPulse.has(key))pulse(type);
  lastPulse.set(key,now);
  return method(message, { ...data, duration: kind === 'success' ? (Number.isFinite(data?.duration) ? data!.duration : 2200) : (Number.isFinite(data?.duration) ? data!.duration : 5000), id: stableId(kind, message, data) });
};

const quiet = (
  kind: string,
  method: typeof sonnerToast.success,
) => (message: ToastMessage, data?: ToastData) =>
  method(message, { ...data, ...(kind === 'loading' ? {} : { duration: Number.isFinite(data?.duration) ? data!.duration : 2800 }), id: stableId(kind, message, data) });

export const toast = {
  success: feedback('success', NotificationType.Success, sonnerToast.success),
  error: feedback('error', NotificationType.Error, sonnerToast.error),
  warning: feedback('warning', NotificationType.Warning, sonnerToast.warning),
  info: quiet('info', sonnerToast.info),
  message: quiet('message', sonnerToast.message),
  loading: quiet('loading', sonnerToast.loading),
  dismiss: sonnerToast.dismiss,
};

/** A single short-lived confirmation per route, counting only server-confirmed stops. */
const stopFeedback = new Map<string, { at: number; stops: Set<string>; action: 'pin' | 'unpin' | 'move' }>();
export function confirmRouteStopFeedback(routeId: string, stopId: string, action: 'pin' | 'unpin' | 'move') {
  const now = Date.now();
  for (const [key, value] of stopFeedback) if (now - value.at > 1800) stopFeedback.delete(key);
  const previous = stopFeedback.get(routeId);
  const stops = previous?.action === action ? previous.stops : new Set<string>();
  stops.add(stopId);
  stopFeedback.set(routeId, { at: now, stops, action });
  const count = stops.size;
  const message = action === 'move' ? (count === 1 ? 'Parada movida.' : 'Ordem da rota atualizada.')
    : action === 'pin' ? (count === 1 ? 'Parada fixada.' : count + ' paradas fixadas.')
    : (count === 1 ? 'Parada desfixada.' : count + ' paradas desfixadas.');
  if (!previous || previous.action !== action) pulse(NotificationType.Success);
  sonnerToast.success(message, { id: 'dfl-stop-feedback:' + routeId, duration: 1800 });
}

/** Cada cópia confirmada é uma ação distinta. O toast é reaproveitado, mas o feedback tátil não é suprimido por texto repetido. */
export function confirmClipboardFeedback(message: string) {
  pulse(NotificationType.Success);
  sonnerToast.success(message, {id:'dfl-clipboard-feedback',duration:1800});
}
