// lib/native/notifications.ts
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  notificationPolicyAllows,
  notificationPresentation,
  notificationTopicCooldownMs,
  resolveNotificationDeliveryPolicy,
  type NotificationDeliveryPolicy,
} from '@/lib/native/notification-delivery-policy';
import { routeReminderHref, stockThresholdHref } from '@/lib/native/notification-target';
// R135_NOTIFICATION_TARGET: aviso individual direciona ao item, grupo fica na lista.
import type {
  DaySchedule,
  HolidayOverride,
  Route,
  StockProduct,
  StorePause,
} from '@/types';
import {
  dateKey,
  minutes,
  nextOperationalClosingAt,
  shiftDateKey,
} from '@/lib/operational-time';

const MAX_ID = 2147483647;
const SHIFT_HORIZON_DAYS = 21;
const SHIFT_NOTICE_MINUTES = 15;
const SUPPLY_CHECK_DELAY_MINUTES = 10;
const ANDROID_CHANNEL_ID = 'dfl-operational-v1';
const lastSent = new Map<string, number>();
const notificationsInFlight = new Set<string>();
const stockProductsInFlight = new Set<string>();

/** R52: Android agenda e cancela em operações assíncronas. Sem uma fila,
 * um agendamento antigo pode concluir DEPOIS de uma configuração mais nova.
 * Separação por owner evita bloquear alertas imediatos de outras categorias.
 */
type ScheduleOwner = 'shift' | 'route-reminder' | `route-duration:${string}`;
const scheduleTails = new Map<ScheduleOwner, Promise<void>>();
const scheduleGenerations = new Map<ScheduleOwner, number>();

function queueOwnerSchedule(owner: ScheduleOwner, task: () => Promise<void>): Promise<void> {
  const generation = (scheduleGenerations.get(owner) || 0) + 1;
  scheduleGenerations.set(owner, generation);
  const previous = scheduleTails.get(owner) || Promise.resolve();
  const current = previous.catch(() => undefined).then(async () => {
    if (scheduleGenerations.get(owner) !== generation) return;
    await task();
  });
  scheduleTails.set(owner, current.catch(() => undefined));
  return current;
}

type NotificationOwner =
  | 'immediate'
  | 'shift'
  | 'route-reminder'
  | 'route-duration'
  | 'stock-supply';

export type NotificationPreferences = {
  enabled: boolean;
  shiftPrepare: boolean;
  shiftOpen: boolean;
  shiftPreClose: boolean;
  shiftClose: boolean;
  ifoodAdsBeforeOpen: boolean;
  ifoodAdsAfterClose: boolean;
  routeOpenReminder: boolean;
  routeStarted: boolean;
  routeFinished: boolean;
  siteOrderNew: boolean;
  ifoodPending: boolean;
  purchasePlanning: boolean;
  stockLow: boolean;
  stockZero: boolean;
  supplyCheck: boolean;
  closingReview: boolean;
  syncFailure: boolean;
  /** Entrega silenciosa/ritmo; configuracao ausente preserva o comportamento legado. */
  deliveryPolicy?: NotificationDeliveryPolicy;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  shiftPrepare: true,
  shiftOpen: false,
  shiftPreClose: true,
  shiftClose: false,
  ifoodAdsBeforeOpen: false,
  ifoodAdsAfterClose: false,
  routeOpenReminder: true,
  routeStarted: true,
  routeFinished: true,
  siteOrderNew: true,
  ifoodPending: true,
  purchasePlanning: true,
  stockLow: true,
  stockZero: true,
  supplyCheck: true,
  closingReview: true,
  syncFailure: true,
};

export function resolveNotificationPreferences(
  value?: Partial<NotificationPreferences>,
): NotificationPreferences {
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...(value || {}),
  };
}

export type NotificationPreferenceKey = Exclude<
  keyof NotificationPreferences,
  'enabled' | 'deliveryPolicy'
>;

function preferenceEnabled(
  value: Partial<NotificationPreferences> | undefined,
  key: NotificationPreferenceKey,
) {
  const resolved = resolveNotificationPreferences(value);
  return resolved.enabled && resolved[key];
}

type ScheduleSettings = {
  alertsEnabled?: boolean;
  routeReminderEnabled?: boolean;
  routeReminderLeadMinutes?: number;
  routeDurationReminderMinutes?: number;
  notificationPreferences?: Partial<NotificationPreferences>;
  schedule?: Record<number, DaySchedule>;
  pauses?: StorePause[];
  holidaysOverrides?: Record<string, HolidayOverride>;
  purchasePlanningTime?: string;
  stockReviewTime?: string;
};

type StockThresholdChange = {
  before: StockProduct;
  after: StockProduct;
};

export function notificationIdFromKey(key: string) {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const value = Math.abs(hash) % MAX_ID;
  return value || 1;
}

function isNative() {
  return Capacitor.isNativePlatform();
}

let channelFlight: Promise<void> | undefined;
export async function ensureNotificationChannel() {
  if (!isNative() || Capacitor.getPlatform() !== 'android') return;
  if (channelFlight) return channelFlight;
  const task = (async () => {
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_CHANNEL_ID,
      name: 'Operação DFL',
      description: 'Alertas operacionais do DFL Entregas',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    await LocalNotifications.registerActionTypes?.({types:[{id:'dfl-open-operation-v1',actions:[{id:'open',title:'Abrir no DFL',foreground:true}]}]});
  } catch (error) {
    console.warn('[NOTIFICATIONS] Falha ao garantir canal Android:', error);
  }
  })();
  channelFlight = task;
  try { await task; } finally { if (channelFlight === task) channelFlight = undefined; }
}

async function hasPermission() {
  if (!isNative()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    const granted = current.display === 'granted';
    if (granted) await ensureNotificationChannel();
    return granted;
  } catch {
    return false;
  }
}

async function requestPermissionExplicitly() {
  if (!isNative()) return false;
  const current = await LocalNotifications.checkPermissions();
  if (current.display === 'granted') {
    await ensureNotificationChannel();
    return true;
  }
  const requested = await LocalNotifications.requestPermissions();
  const granted = requested.display === 'granted';
  if (granted) await ensureNotificationChannel();
  return granted;
}

function persistentLastSent(key: string) {
  const memory = lastSent.get(key) || 0;
  try {
    const persisted = Number(localStorage.getItem(`dfl-notification:${key}`) || 0);
    return Math.max(memory, Number.isFinite(persisted) ? persisted : 0);
  } catch {
    return memory;
  }
}

function rememberSent(key: string, value: number) {
  lastSent.set(key, value);
  try {
    localStorage.setItem(`dfl-notification:${key}`, String(value));
  } catch {
    // WebView sem storage disponível: o cooldown em memória continua valendo.
  }
}

async function cancelOwner(owner: NotificationOwner) {
  if (!isNative()) return;

  try {
    const pending = await LocalNotifications.getPending();
    const notifications = pending.notifications.filter(
      (item) => (item.extra as { dflOwner?: string } | undefined)?.dflOwner === owner,
    );
    if (notifications.length) {
      await LocalNotifications.cancel({ notifications });
    }
  } catch (error) {
    console.warn(`[NOTIFICATIONS] Falha ao limpar ${owner}:`, error);
  }
}

async function cancelId(id: number) {
  if (!isNative()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Cancelamento idempotente.
  }
}

function ownerExtra(
  owner: NotificationOwner,
  extra?: Record<string, unknown>,
) {
  return {
    dflOwner: owner,
    ...extra,
  };
}

export async function notifyOperational(
  key: string,
  title: string,
  body: string,
  options?: {
    cooldownMs?: number;
    extra?: Record<string, unknown>;
    preferences?: Partial<NotificationPreferences>;
    preferenceKey?: NotificationPreferenceKey;
  },
) {
  // Internal history records a real application event, not an Android delivery receipt.
  // The device toggle, quiet hours and permissions affect only the external alert.
  if(typeof window!=='undefined'&&!key.startsWith('test:')&&(!options?.preferenceKey||resolveNotificationPreferences(options.preferences)[options.preferenceKey])){
    window.dispatchEvent(new CustomEvent('dfl:notification-inbox-event',{detail:{key,title,body,category:options?.preferenceKey||'system',extra:options?.extra,cooldownMs:options?.cooldownMs??60000}}));
  }
  if (!isNative()) return false;
  if (
    options?.preferenceKey &&
    !preferenceEnabled(options.preferences, options.preferenceKey)
  ) {
    return false;
  }

  const now = Date.now();
  const deliveryPolicy = resolveNotificationDeliveryPolicy(options?.preferences?.deliveryPolicy);
  if (!notificationPolicyAllows(options?.preferenceKey, new Date(now), deliveryPolicy)) return false;
  const topicCooldown = notificationTopicCooldownMs(options?.preferenceKey, deliveryPolicy);
  const topicKey = options?.preferenceKey ? `p360-topic:${options.preferenceKey}` : '';
  if (topicCooldown && now - persistentLastSent(topicKey) < topicCooldown) return false;
  const cooldown = options?.cooldownMs ?? 60_000;
  if (now - persistentLastSent(key) < cooldown) return false;
  if (notificationsInFlight.has(key)) return false;
  notificationsInFlight.add(key);

  try {
    if (!(await hasPermission())) return false;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notificationIdFromKey(key),
          ...notificationPresentation(title,body,deliveryPolicy,Boolean(options?.extra?.href)),
          channelId: ANDROID_CHANNEL_ID,
          // R228: pedidos do Site usam entrega imediata do plugin, sem alarme agendado
          // que o Android poderia entregar muito depois do evento original.
          ...(key.startsWith('site-order:') ? {} : { schedule: {
            at: new Date(now + 500),
            allowWhileIdle: true,
          } }),
          extra: ownerExtra('immediate', {
            ...options?.extra,
            dflPreferenceKey: options?.preferenceKey,
          }),
        },
      ],
    });

    rememberSent(key, now);
    if (topicCooldown) rememberSent(topicKey, now);
    return true;
  } catch (error) {
    console.error('[NOTIFICATIONS] Falha operacional:', error);
    return false;
  } finally {
    notificationsInFlight.delete(key);
  }
}

function weekdayFromDateKey(key: string) {
  return new Date(`${key}T12:00:00Z`).getUTCDay();
}

function isPaused(pauses: StorePause[] | undefined, key: string) {
  return Boolean(
    pauses?.some(
      (pause) =>
        key >= pause.start_date.slice(0, 10) &&
        key <= pause.end_date.slice(0, 10),
    ),
  );
}

function resolvedDay(
  key: string,
  settings: ScheduleSettings,
): DaySchedule | undefined {
  if (isPaused(settings.pauses, key)) return undefined;

  const holiday = settings.holidaysOverrides?.[key];
  if (holiday) {
    return {
      active: holiday.active,
      shifts: holiday.shifts || [],
    };
  }

  return settings.schedule?.[weekdayFromDateKey(key)];
}

function operationalDateTime(key: string, time: string) {
  return new Date(`${key}T${time}:00-03:00`);
}

function minusMinutes(value: Date, amount: number) {
  return new Date(value.getTime() - amount * 60_000);
}

function shiftCloseAt(key: string, start: string, end: string) {
  const startMinutes = minutes(start);
  const endMinutes = minutes(end);
  if (startMinutes < 0 || endMinutes < 0 || startMinutes === endMinutes) {
    return null;
  }

  const closeKey = endMinutes < startMinutes ? shiftDateKey(key, 1) : key;
  return operationalDateTime(closeKey, end);
}

export async function syncShiftNotifications(settings: ScheduleSettings) {
  if (!isNative()) return;
  return queueOwnerSchedule('shift', async () => {

  await cancelOwner('shift');
  const preferences = resolveNotificationPreferences(
    settings.notificationPreferences,
  );
  if (!preferences.enabled || !settings.schedule) return;
  if (!(await hasPermission())) return;

  const now = new Date();
  const today = dateKey(now);
  const validTime = (value: string | undefined, fallback: string) =>
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '') ? value! : fallback;
  const purchasePlanningTime = validTime(
    settings.purchasePlanningTime,
    '12:00',
  );
  const stockReviewTime = validTime(settings.stockReviewTime, '23:30');
  const notifications: Array<{
    id: number;
    title: string;
    body: string;
    actionTypeId?:string;
    channelId: string;
    schedule: { at: Date; allowWhileIdle: boolean };
    extra: Record<string, unknown>;
  }> = [];

  const push = (
    key: string,
    title: string,
    body: string,
    at: Date,
    preferenceKey: NotificationPreferenceKey,
    href = '/loja',
  ) => {
    if (!preferences[preferenceKey]) return;
    if (!notificationPolicyAllows(preferenceKey, at, preferences.deliveryPolicy)) return;
    if (at.getTime() <= now.getTime() + 5_000) return;

    notifications.push({
      id: notificationIdFromKey(key),
      ...notificationPresentation(title,body,preferences.deliveryPolicy),
      channelId: ANDROID_CHANNEL_ID,
      schedule: { at, allowWhileIdle: true },
      extra: ownerExtra('shift', {
        href,
        dflPreferenceKey: preferenceKey,
      }),
    });
  };

  for (let offset = 0; offset < SHIFT_HORIZON_DAYS; offset += 1) {
    const key = shiftDateKey(today, offset);
    const day = resolvedDay(key, settings);
    if (!day?.active || !day.shifts?.length) continue;

    push(
      `shift:purchase-planning:${key}`,
      'Hora de organizar as compras',
      'Registre compras, recebimentos e o que precisa ser reposto para a operação de hoje.',
      operationalDateTime(key, purchasePlanningTime),
      'purchasePlanning',
      '/abastecimentos',
    );

    push(
      `shift:closing-review:${key}`,
      `Conferência do estoque às ${stockReviewTime.replace(':', 'h')}`,
      'Registre saídas e ajustes pendentes e deixe o estoque correto para o próximo expediente.',
      operationalDateTime(key, stockReviewTime),
      'closingReview',
      '/estoque',
    );

    day.shifts.forEach((shift, index) => {
      const start = operationalDateTime(key, shift.start);
      const close = shiftCloseAt(key, shift.start, shift.end);
      if (!close) return;

      push(
        `shift:ifood-ads-open:${key}:${index}`,
        'Confira o anúncio do iFood',
        `O turno começa às ${shift.start}. Abra o iFood e confira se deseja ativar seu anúncio.`,
        minusMinutes(start, 5),
        'ifoodAdsBeforeOpen',
        '/mais/notificacoes',
      );
      push(
        `shift:ifood-ads-close:${key}:${index}`,
        'Revise o anúncio após o expediente',
        `Passaram 15 minutos do fechamento previsto às ${shift.end}. Confira no iFood se o anúncio deve ser pausado.`,
        new Date(close.getTime() + 15 * 60_000),
        'ifoodAdsAfterClose',
        '/mais/notificacoes',
      );

      push(
        `shift:prepare:${key}:${index}`,
        'Expediente em 15 minutos',
        `Prepare equipe, estoque e operação para o turno das ${shift.start}.`,
        minusMinutes(start, SHIFT_NOTICE_MINUTES),
        'shiftPrepare',
      );

      push(
        `shift:open:${key}:${index}`,
        'Expediente iniciado',
        `O turno das ${shift.start} começou. A operação está em horário de atendimento.`,
        start,
        'shiftOpen',
      );

      push(
        `shift:preclose:${key}:${index}`,
        'Fechamento em 15 minutos',
        'Revise rotas abertas, confirmações do iFood e pendências antes de encerrar.',
        minusMinutes(close, SHIFT_NOTICE_MINUTES),
        'shiftPreClose',
      );

      // O fechamento real depende da operação: não agendamos encerramento cego por horário.
    });
  }

  if (!notifications.length) return;

  try {
    await LocalNotifications.schedule({ notifications });
  } catch (error) {
    console.error('[NOTIFICATIONS] Falha ao agendar expediente:', error);
  }
  });
}

export async function syncOpenRouteReminderNotifications(
  routes: Route[],
  settings: ScheduleSettings,
) {
  if (!isNative()) return;
  return queueOwnerSchedule('route-reminder', async () => {

  await cancelOwner('route-reminder');
  if (
    settings.routeReminderEnabled === false ||
    !preferenceEnabled(
      settings.notificationPreferences,
      'routeOpenReminder',
    ) ||
    !settings.schedule
  ) {
    return;
  }

  const active = routes.filter(
    (route) => route.status === 'aberta' && Boolean(route.started_at || route.departure_time),
  );
  if (!active.length) return;

  const closing = nextOperationalClosingAt(
    new Date(),
    settings.schedule,
    settings.pauses,
    settings.holidaysOverrides,
  );
  if (!closing) return;

  const now = new Date();
  const normalReminder = minusMinutes(closing, routeReminderMinutes(settings.routeReminderLeadMinutes,15));
  const at =
    normalReminder.getTime() > now.getTime()
      ? normalReminder
      : new Date(now.getTime() + 5_000);

  if (at.getTime() >= closing.getTime()) return;
  if (!notificationPolicyAllows('routeOpenReminder', at, settings.notificationPreferences?.deliveryPolicy)) return;
  if (!(await hasPermission())) return;

  const count = active.length;
  const names = active.slice(0, 2).map((route) => route.name).join(', ');
  const remaining = count > 2 ? ` e mais ${count - 2}` : '';

  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notificationIdFromKey(`route-reminder:${closing.toISOString()}`),
          channelId: ANDROID_CHANNEL_ID,
          ...notificationPresentation(count===1?'Rota ainda aberta':`${count} ${count===1?'rota ainda aberta':'rotas ainda abertas'}`,count===1?`Finalize ${names} antes de encerrar o expediente.`:`Ainda estão abertas: ${names}${remaining}.`,settings.notificationPreferences?.deliveryPolicy),
          schedule: { at, allowWhileIdle: true },
          extra: ownerExtra('route-reminder', {
            href: routeReminderHref(active),
            dflTargetType: active.length === 1 ? 'route' : undefined,
            dflEntityId: active.length === 1 ? active[0].id : undefined,
            dflPreferenceKey: 'routeOpenReminder',
          }),
        },
      ],
    });
  } catch (error) {
    console.error('[NOTIFICATIONS] Falha no lembrete de rota:', error);
  }
  });
}

export const notifyNewSiteOrder = (
  deliveryId: string,
  customerName?: string,
  preferences?: Partial<NotificationPreferences>,
) =>
  notifyOperational(
    `site-order:${deliveryId}`,
    'Novo pedido do site',
    customerName?.trim()
      ? `${customerName.trim()} enviou um pedido. Confira na Caixa de Entrada e organize a rota após a aprovação.`
      : 'Chegou um pedido do Site. Confira na Caixa de Entrada.',
    {
      cooldownMs: 30 * 60_000,
      extra: {
        href: `/loja/caixa-de-entrada?aba=site&pedido=${encodeURIComponent(deliveryId)}`,
        dflTargetType: 'site-order',
        dflEntityId: deliveryId,
      },
      preferences,
      preferenceKey: 'siteOrderNew',
    },
  );

const routeDurationText = (startedAt: string, endedAt = new Date().toISOString()) => {
  const ms = Math.max(0, new Date(endedAt).getTime() - new Date(startedAt).getTime());
  const total = Math.round(ms / 60_000);
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutesPart = total % 60;
  return minutesPart ? `${hours}h ${minutesPart}min` : `${hours}h`;
};

export const notifyRouteStarted = (
  routeId: string,
  routeName: string,
  motoboyName: string,
  startedByName: string,
  stops: number,
  orders: number,
  preferences?: Partial<NotificationPreferences>,
) =>
  notifyOperational(
    `route-started:${routeId}`,
    'Rota iniciada',
    `${routeName} saiu com ${motoboyName || 'motoboy não informado'} · ${stops} ${stops === 1 ? 'parada' : 'paradas'} · ${orders} ${orders === 1 ? 'pedido' : 'pedidos'}. Iniciada por ${startedByName || 'usuário logado'}.`,
    {
      cooldownMs: 60_000,
      extra: { href: `/rotas/details?id=${encodeURIComponent(routeId)}` },
      preferences,
      preferenceKey: 'routeStarted',
    },
  );

/** Allowed intervals preserve legacy defaults on old/invalid persisted settings. */
export function routeReminderMinutes(value: unknown, fallback:15|60): number {
  const allowed=fallback===15?[5,10,15,30,60]:[15,30,60,90,120];
  return typeof value==='number'&&allowed.includes(value)?value:fallback;
}

export async function scheduleRouteDurationReminder(
  route: Route,
  preferences?: Partial<NotificationPreferences>,
  settings?: Pick<ScheduleSettings,'routeReminderEnabled'|'routeDurationReminderMinutes'>,
) {
  if (!isNative()) return false;
  let scheduled=false;
  await queueOwnerSchedule(`route-duration:${route.id}`,async()=>{
    const id=notificationIdFromKey(`route-duration:${route.id}`);
    const startedRaw=route.started_at||route.departure_time;
    const started=startedRaw?new Date(startedRaw):null;
    if(settings?.routeReminderEnabled===false||!preferenceEnabled(preferences,'routeOpenReminder')||!startedRaw||!started||!Number.isFinite(started.getTime())||route.status==='fechada'||Boolean(route.end_time)){
      await cancelId(id);return;
    }
    const minutes=routeReminderMinutes(settings?.routeDurationReminderMinutes,60);
    const expected=new Date(started.getTime()+minutes*60_000);
    // Never reissue an overdue duration alert on every snapshot or app opening.
    const at=expected.getTime()>Date.now()?expected:null;
    if(!at||!notificationPolicyAllows('routeOpenReminder',at,preferences?.deliveryPolicy)){await cancelId(id);return;}
    await cancelId(id);
    if(!(await hasPermission()))return;
    try{
      await LocalNotifications.schedule({notifications:[{
        id,channelId:ANDROID_CHANNEL_ID,...notificationPresentation('Rota aberta há bastante tempo',`${route.name} está aberta há pelo menos ${minutes} min. Se a operação já terminou, finalize a rota.`,preferences?.deliveryPolicy),
        schedule:{at,allowWhileIdle:true},
        extra:ownerExtra('route-duration',{href:`/rotas/details?id=${encodeURIComponent(route.id)}`,dflPreferenceKey:'routeOpenReminder'}),
      }]});
      scheduled=true;
    }catch(error){console.error('[NOTIFICATIONS] Falha no lembrete de duração da rota:',error);}
  });
  return scheduled;
}

export async function cancelRouteDurationReminder(routeId: string) {
  await queueOwnerSchedule(`route-duration:${routeId}`,()=>cancelId(notificationIdFromKey(`route-duration:${routeId}`)));
}

export const notifyIfoodRoutePending = (
  routeId: string,
  routeName: string,
  count: number,
  preferences?: Partial<NotificationPreferences>,
) =>
  notifyOperational(
    `ifood-route:${routeId}`,
    'Confirmações do iFood pendentes',
    `${count} ${
      count === 1 ? 'pedido ainda precisa' : 'pedidos ainda precisam'
    } ser confirmado${count === 1 ? '' : 's'} no iFood após ${routeName}.`,
    {
      cooldownMs: 5 * 60_000,
      extra: {
        href: `/confirmacoes?route=${encodeURIComponent(routeId)}`,
      },
      preferences,
      preferenceKey: 'ifoodPending',
    },
  );

export const notifyShiftFinished = (motoboyId?: string, motoboyName?: string, preferences?: Partial<NotificationPreferences>) =>
  notifyOperational(
    `shift-finished:${new Date().toISOString().slice(0,10)}`,
    'Expediente finalizado',
    motoboyName ? `Última rota encerrada · ${motoboyName}. Toque para conferir o acerto.` : 'Última rota encerrada. Toque para conferir o acerto.',
    {
      cooldownMs: 60_000,
      extra: { href: motoboyId ? `/motoboys/acerto?id=${encodeURIComponent(motoboyId)}` : '/motoboys' },
      preferences,
      preferenceKey: 'shiftClose',
    },
  );

export const notifyRouteFinished = (
  routeId: string,
  routeName: string,
  preferences?: Partial<NotificationPreferences>,
  details?: { startedAt?: string; endedAt?: string; motoboyName?: string; stops?: number; orders?: number },
) => {
  const duration = details?.startedAt ? ` · duração ${routeDurationText(details.startedAt, details.endedAt)}` : '';
  const operation = details ? ` · ${details.stops ?? 0} ${details.stops === 1 ? 'parada' : 'paradas'} · ${details.orders ?? 0} ${details.orders === 1 ? 'pedido' : 'pedidos'}` : '';
  return notifyOperational(
    `route-finished:${routeId}`,
    'Rota finalizada',
    `${routeName}${details?.motoboyName ? ` · ${details.motoboyName}` : ''}${duration}${operation}.`,
    {
      cooldownMs: 5 * 60_000,
      extra: { href: `/rotas/details?id=${encodeURIComponent(routeId)}` },
      preferences,
      preferenceKey: 'routeFinished',
    },
  );
};

export const notifySyncFailure = (
  preferences?: Partial<NotificationPreferences>,
) =>
  notifyOperational(
    'sync-failure',
    'Falha de sincronização',
    'Há dados que não puderam ser sincronizados. Abra o app e verifique a conexão.',
    {
      cooldownMs: 15 * 60_000,
      extra: { href: '/mais' },
      preferences,
      preferenceKey: 'syncFailure',
    },
  );

export async function scheduleStockSupplyCheckReminder(
  supplyId: string,
  supplier?: string,
  itemsCount?: number,
  preferences?: Partial<NotificationPreferences>,
) {
  if (!isNative()) return false;
  if (!preferenceEnabled(preferences, 'supplyCheck')) return false;

  const key = `stock-supply:${supplyId}`;
  const id = notificationIdFromKey(key);
  await cancelId(id);

  try {
    if (!(await hasPermission())) return false;

    const at = new Date(Date.now() + SUPPLY_CHECK_DELAY_MINUTES * 60_000);
    if (!notificationPolicyAllows('supplyCheck', at, preferences?.deliveryPolicy)) return false;
    const detail = supplier?.trim() || 'Compra recebida';
    const countText =
      itemsCount && itemsCount > 0
        ? `${itemsCount} ${itemsCount === 1 ? 'item aguarda' : 'itens aguardam'}`
        : 'A compra aguarda';

    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          channelId: ANDROID_CHANNEL_ID,
          ...notificationPresentation('Compra aguardando conferência',`${detail}: ${countText} conferência e lançamento no estoque.`,preferences?.deliveryPolicy),
          schedule: {
            at,
            allowWhileIdle: true,
          },
          extra: ownerExtra('stock-supply', {
            href: `/abastecimentos/detalhes?id=${encodeURIComponent(supplyId)}`,
            dflPreferenceKey: 'supplyCheck',
          }),
        },
      ],
    });

    return true;
  } catch (error) {
    console.error('[NOTIFICATIONS] Falha no lembrete da compra:', error);
    return false;
  }
}

export async function cancelStockSupplyCheckReminder(supplyId: string) {
  await cancelId(notificationIdFromKey(`stock-supply:${supplyId}`));
}

export async function cancelAllOperationalNotifications() {
  if (!isNative()) return;
  await Promise.all([
    cancelOwner('immediate'),
    cancelOwner('shift'),
    cancelOwner('route-reminder'),
    cancelOwner('route-duration'),
    cancelOwner('stock-supply'),
  ]);
}

export async function reconcileNotificationPreferences(
  previous: Partial<NotificationPreferences> | undefined,
  next: Partial<NotificationPreferences> | undefined,
) {
  if (!isNative()) return;
  const before = resolveNotificationPreferences(previous);
  const after = resolveNotificationPreferences(next);

  if (!after.enabled) {
    await cancelAllOperationalNotifications();
    return;
  }

  const disabled = (Object.keys(after) as Array<keyof NotificationPreferences>)
    .filter((key) => key !== 'enabled' && key !== 'deliveryPolicy' && before[key] && !after[key]);
  const beforePolicy = resolveNotificationDeliveryPolicy(before.deliveryPolicy);
  const afterPolicy = resolveNotificationDeliveryPolicy(after.deliveryPolicy);
  const policyChanged = JSON.stringify(beforePolicy) !== JSON.stringify(afterPolicy);
  const detailChanged=(beforePolicy.detail??'detailed')!==(afterPolicy.detail??'detailed')||Boolean(beforePolicy.quickActions)!==Boolean(afterPolicy.quickActions);
  if (!disabled.length && !policyChanged) return;

  try {
    const pending = await LocalNotifications.getPending();
    const disabledSet = new Set(disabled);
    const refresh:Parameters<typeof LocalNotifications.schedule>[0]['notifications']=[];
    const notifications = pending.notifications.filter((item) => {
      const extra = item.extra as { dflPreferenceKey?: NotificationPreferenceKey; dflOwner?: string; href?:string } | undefined;
      if (!extra?.dflPreferenceKey) return false;
      if (disabledSet.has(extra.dflPreferenceKey)) return true;
      if (!policyChanged) return false;
      const scheduled = (item as { schedule?: { at?: Date | string } }).schedule?.at;
      const when = scheduled ? new Date(scheduled) : new Date();
      // Old pending schedules are canceled if now prohibited; shift/route are
      // reconstructed from the existing store settings after save in the UI.
      if(!notificationPolicyAllows(extra.dflPreferenceKey,when,afterPolicy))return true;
      // Re-render already queued notifications before exposing a new privacy setting.
      // No attempt to reconstruct details from a previously redacted body.
      if(detailChanged&&extra.dflOwner){
        if(scheduled&&Number.isFinite(when.getTime())&&when.getTime()>Date.now()+1000){
          refresh.push({id:item.id,channelId:ANDROID_CHANNEL_ID,extra:item.extra,...notificationPresentation(item.title,item.body,afterPolicy,Boolean(extra.href)),schedule:{at:when,allowWhileIdle:true}});
        }
        return true;
      }
      return false;
    });
    if (notifications.length) await LocalNotifications.cancel({ notifications });
    if(refresh.length)await LocalNotifications.schedule({notifications:refresh});
  } catch (error) {
    console.warn('[NOTIFICATIONS] Falha ao reconciliar categorias:', error);
  }
}

export async function notificationPermissionStatus() {
  if (!isNative()) return 'web' as const;
  try {
    const current = await LocalNotifications.checkPermissions();
    return current.display;
  } catch {
    return 'unknown' as const;
  }
}

export async function requestNotificationPermission() {
  return requestPermissionExplicitly();
}

export async function sendTestNotification() {
  return notifyOperational(
    `test:${Date.now()}`,
    'DFL Entregas',
    'Notificações operacionais funcionando corretamente.',
    {
      cooldownMs: 0,
      extra: { href: '/mais/notificacoes' },
    },
  );
}

export async function notifyStockThresholdChanges(
  changes: StockThresholdChange[],
  preferences?: Partial<NotificationPreferences>,
) {
  if (!resolveNotificationPreferences(preferences).enabled) return false;
  // Nunca avisar a mesma edição duas vezes. A trava é adquirida ANTES de
  // qualquer await, cobrindo chamadas simultâneas de diferentes movimentações.
  const relevant = changes
    .filter(({ after }) => after.active !== false)
    .map(({ before, after }) => {
      const zeroCrossed = before.current_quantity > 0 && after.current_quantity <= 0;
      const lowCrossed = after.minimum_quantity > 0 &&
        before.current_quantity > after.minimum_quantity &&
        after.current_quantity <= after.minimum_quantity;
      if (zeroCrossed && preferenceEnabled(preferences, 'stockZero')) return { product: after, level: 'zero' as const };
      if (lowCrossed && preferenceEnabled(preferences, 'stockLow')) return { product: after, level: 'low' as const };
      return null;
    })
    .filter((item): item is { product: StockProduct; level: 'zero' | 'low' } => Boolean(item));
  if (!relevant.length) return false;
  const now = Date.now();
  const alertable = relevant.filter((item) =>
    now - persistentLastSent(`stock-product:${item.product.id}:${item.level}`) >= 2 * 60 * 60_000 &&
    !stockProductsInFlight.has(`stock-product:${item.product.id}:${item.level}`),
  );
  if (!alertable.length) return false;
  const keys = alertable.map(item => `stock-product:${item.product.id}:${item.level}`);
  for (const key of keys) stockProductsInFlight.add(key);
  try {
    // Movimentações feitas com o app aberto recebem feedback na própria tela.
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') return false;
    if (isNative()) {
      try {
        if ((await CapacitorApp.getState()).isActive) return false;
      } catch { /* fallback para document.visibilityState */ }
    }
    const zero = alertable.filter((item) => item.level === 'zero');
    const names = alertable.slice(0, 3).map((item) => item.product.name).join(', ');
    const rest = alertable.length > 3 ? ` e mais ${alertable.length - 3}` : '';
    const title = zero.length
      ? (zero.length === 1 ? 'Produto zerado no estoque' : `${zero.length} ${zero.length===1?'produto zerado':'produtos zerados'}`)
      : (alertable.length === 1 ? 'Estoque no nível de reposição' : `${alertable.length} produtos precisam de reposição`);
    const body = zero.length
      ? `${names}${rest}. Reponha o estoque antes que afete a operação.`
      : `${names}${rest} ${alertable.length === 1 ? 'atingiu' : 'atingiram'} o nível mínimo cadastrado.`;
    const key = `stock-threshold:${alertable
      .map((item) => `${item.product.id}:${item.level}`)
      .sort().join('|')}`;
    const sent = await notifyOperational(key, title, body, {
      cooldownMs: 30 * 60_000,
      preferences,
      preferenceKey: zero.length ? 'stockZero' : 'stockLow',
      extra: {
        href: stockThresholdHref(alertable.map((item) => item.product)),
        dflGroupedStockAlert: alertable.length > 1,
        dflTargetType: alertable.length === 1 ? 'stock-product' : undefined,
        dflEntityId: alertable.length === 1 ? alertable[0].product.id : undefined,
      },
    });
    if (sent) {
      for (const item of alertable) rememberSent(`stock-product:${item.product.id}:${item.level}`, now);
    }
    return sent;
  } finally {
    for (const key of keys) stockProductsInFlight.delete(key);
  }
}
