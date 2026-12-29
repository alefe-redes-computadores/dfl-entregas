// app/confirmacoes/page.tsx
'use client';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { CLIPBOARD_MANUAL_HINT, appendPasted, readClipboard, writeClipboardText } from '@/lib/native/clipboard';
import {CreateAction} from '@/components/layout/CreateAction';

import { useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronDown,
  Clock3,
  Copy,
  ExternalLink,
  Hash,
  Pencil,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  TimerReset,
  CalendarDays,
  ChevronRight,
  Plus,
  Trash2,
  ClipboardPaste,
  X,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { useAppStore } from '@/store/useAppStore';
import { fulfillmentLabel, getFulfillmentMode } from '@/lib/delivery-mode';
import { dateFromKey, dateKey, deliveryDate, shiftDateKey } from '@/lib/operational-time';
import {
  getIfoodConfirmationInfo,
  isIfoodOrder,
  type IfoodConfirmationState,
} from '@/lib/ifood-confirmations';
import type { Delivery, IfoodPendingConfirmation } from '@/types';
import { buildConfirmationIndexes } from '@/lib/ifood-confirmation-index';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { deliveryCustomerCharge, deliveryEconomicValue, deliveryIfoodSubsidy } from '@/lib/delivery-finance';
import { CompletionReceiptNote } from '@/components/customers/ReceiveLaterChoice';

type QueueFilter = 'all' | IfoodConfirmationState;

const normalize = (value: unknown) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const money = (value = 0) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// R282: abreviação somente visual; nunca altera ID usado em cópia, busca ou integração.
const compactOrderReference = (value?: string | null) => {
  const ref = String(value || '').trim();
  return ref.length > 12 ? `${ref.slice(0, 3)}…${ref.slice(-7)}` : ref;
};

const waitingLabel = (value?: string) => {
  if (!value) return 'Horário não registrado';

  const created = new Date(value).getTime();
  if (!Number.isFinite(created)) return 'Horário não registrado';

  const minutes = Math.max(0, Math.floor((Date.now() - created) / 60000));

  if (minutes < 1) return 'Agora';
  if (minutes < 60) return `Há ${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours < 24) return rest ? `Há ${hours}h ${rest}min` : `Há ${hours}h`;

  const days = Math.floor(hours / 24);
  return `Há ${days} dia${days === 1 ? '' : 's'}`;
};

const stateMeta: Record<
  IfoodConfirmationState,
  { label: string; description: string; className: string }
> = {
  ready: {
    label: 'Pronto para confirmar',
    description: 'ID e código disponíveis',
    className: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400',
  },
  missing_code: {
    label: 'Aguardando código',
    description: 'ID disponível, código ainda não informado',
    className: 'border-amber-500/25 bg-amber-500/10 text-amber-400',
  },
  missing_id: {
    label: 'Falta ID do iFood',
    description: 'Complete os dados do pedido antes de confirmar',
    className: 'border-red-500/25 bg-red-500/10 text-red-400',
  },
};

export default function ConfirmacoesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedDate = searchParams.get('date');
  const requestedRouteId = searchParams.get('route');
  const requestedRouteName = searchParams.get('routeName');
  const initialDateKey =
    requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
      ? requestedDate
      : dateKey(new Date());
  const deliveries = useAppStore((state) => state.deliveries);
  const routes = useAppStore((state) => state.routes);
  const customers = useAppStore((state) => state.customers);
  const motoboys = useAppStore((state) => state.motoboys);
  const ifoodPendingConfirmations = useAppStore(
    (state) => state.ifoodPendingConfirmations,
  );
  const addIfoodPendingConfirmations = useAppStore(
    (state) => state.addIfoodPendingConfirmations,
  );
  const updateIfoodPendingConfirmation = useAppStore(
    (state) => state.updateIfoodPendingConfirmation,
  );
  const deleteIfoodPendingConfirmation = useAppStore(
    (state) => state.deleteIfoodPendingConfirmation,
  );
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const updateCustomer = useAppStore((state) => state.updateCustomer);

  const [filter, setFilter] = useState<QueueFilter>('all');
  const [query, setQuery] = useState('');
  const [isBatchOpen, setIsBatchOpen] = useState(() => searchParams.get('add') === '1');
  const [batchText, setBatchText] = useState('');
  const [isBatchSaving, setIsBatchSaving] = useState(false);
  const [manualView, setManualView] = useState<'pending' | 'resolved'>('pending');
  const [manualSectionOpen, setManualSectionOpen] = useState(true);
  const [operationalSectionOpen, setOperationalSectionOpen] = useState(true);
  const [manualSearch, setManualSearch] = useState('');
  const [pendingDeleteManual, setPendingDeleteManual] = useState<IfoodPendingConfirmation | null>(null);
  const [deletingManual, setDeletingManual] = useState(false);
  const [manualBusyIds, setManualBusyIds] = useState<Set<string>>(() => new Set());
  const manualBusyRef = useRef(new Set<string>());
  const batchSavingRef = useRef(false);
  const [selectedDateKey, setSelectedDateKey] = useState(() => initialDateKey);
  const selectedDate = dateFromKey(selectedDateKey);
  const selectedDateLabel =
    selectedDateKey === dateKey(new Date())
      ? 'Hoje'
      : selectedDate.toLocaleDateString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });

  const confirmationReturn = useMemo(() => {
    const params = new URLSearchParams({
      date: selectedDateKey,
    });

    if (requestedRouteId) {
      params.set('route', requestedRouteId);
    }

    if (requestedRouteName) {
      params.set('routeName', requestedRouteName);
    }

    return `/confirmacoes?${params.toString()}`;
  }, [
    requestedRouteId,
    requestedRouteName,
    selectedDateKey,
  ]);

  const deliveryDateSuffix = `&date=${encodeURIComponent(selectedDateKey)}`;

  const confirmationIndexes = useMemo(
    () => buildConfirmationIndexes(deliveries, customers, routes),
    [deliveries, customers, routes],
  );

  const selfConfirmRouteIds = useMemo(() => new Set(
    routes.filter((route) => motoboys.some((motoboy) =>
      motoboy.id === route.motoboy_id && motoboy.ifood_confirmation_mode === 'motoboy'))
      .map((route) => route.id),
  ), [routes, motoboys]);
  const allIfood = useMemo(
    () => deliveries.filter((delivery) => isIfoodOrder(delivery) &&
      (!delivery.route_id || !selfConfirmRouteIds.has(delivery.route_id))),
    [deliveries, selfConfirmRouteIds],
  );

  const selectedIfood = useMemo(
    () =>
      allIfood.filter((delivery) => {
        const created = deliveryDate(delivery);
        return Boolean(created) && dateKey(created) === selectedDateKey &&
          (!requestedRouteId || delivery.route_id === requestedRouteId);
      }),
    [allIfood, selectedDateKey, requestedRouteId],
  );

  const normalizedQueueQuery = useMemo(() => normalize(query.trim()), [query]);
  const queue = useMemo(
    () =>
      selectedIfood
        .filter((delivery) => !delivery.completed)
        .map((delivery) => {
          const customer = confirmationIndexes.customersById.get(delivery.customer_id);
          // A conta do cliente não prova o código deste pedido específico.
          // Nunca classificar código histórico como confirmação pronta.
          const confirmation = getIfoodConfirmationInfo(delivery);
          const created = deliveryDate(delivery);
          const haystack = normalizedQueueQuery ? normalize(
            [
              delivery.order_id,
              delivery.ifood_id,
              delivery.confirmation_code,
              delivery.customer_name,
              customer?.name,
              customer?.phone,
              fulfillmentLabel(delivery),
            ].join(' '),
          ) : '';

          return {
            delivery,
            customer,
            confirmation,
            created,
            haystack,
          };
        })
        .filter(({ confirmation, haystack }) => {
          const matchesFilter = filter === 'all' || confirmation.state === filter;
          const matchesQuery = !normalizedQueueQuery || haystack.includes(normalizedQueueQuery);
          return matchesFilter && matchesQuery;
        })
        .sort((a, b) => {
          const urgentDiff = Number(Boolean(b.delivery.is_urgent)) - Number(Boolean(a.delivery.is_urgent));
          if (urgentDiff !== 0) return urgentDiff;

          const stateRank: Record<IfoodConfirmationState, number> = {
            ready: 0,
            missing_code: 1,
            missing_id: 2,
          };

          const stateDiff =
            stateRank[a.confirmation.state] - stateRank[b.confirmation.state];
          if (stateDiff !== 0) return stateDiff;

          return (
            new Date(a.created || 0).getTime() - new Date(b.created || 0).getTime()
          );
        }),
    [selectedIfood, confirmationIndexes, filter, normalizedQueueQuery],
  );

  const metrics = useMemo(() => {
    const pending = selectedIfood.filter((delivery) => !delivery.completed);
    const withoutCode = pending.filter((delivery) => {
      return getIfoodConfirmationInfo(delivery).code.length !== 4;
    }).length;
    const completed = selectedIfood.filter((delivery) => delivery.completed).length;

    return {
      pending: pending.length,
      withoutCode,
      completed,
    };
  }, [selectedIfood]);

  const manualOperationalContext = (item: IfoodPendingConfirmation) => {
    const route = item.route_id
      ? confirmationIndexes.routesById.get(item.route_id)
      : undefined;

    if (!route) {
      return {
        key: 'manual' as const,
        rank: 3,
        label: 'Avulso',
        routeName: item.route_name || 'Sem rota',
        motoboy: '',
        tone: 'border-zinc-700 bg-zinc-800/60 text-zinc-300',
      };
    }

    if (route.status === 'fechada') {
      return {
        key: 'post' as const,
        rank: 2,
        label: 'Pós-rota',
        routeName: route.name,
        motoboy: route.motoboy_name || '',
        tone: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
      };
    }

    if (route.started_at) {
      return {
        key: 'street' as const,
        rank: 0,
        label: 'Na rua agora',
        routeName: route.name,
        motoboy: route.motoboy_name || '',
        tone: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
      };
    }

    return {
      key: 'prep' as const,
      rank: 1,
      label: 'Preparando saída',
      routeName: route.name,
      motoboy: route.motoboy_name || '',
      tone: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    };
  };

  const pendingManualConfirmations = useMemo(
    () =>
      ifoodPendingConfirmations
        .filter((item) => (item.status || 'pending') === 'pending')
        .filter((item) => !requestedRouteId || item.route_id === requestedRouteId)
        .sort((a, b) => {
          const deliveryA = a.delivery_id ? confirmationIndexes.deliveriesById.get(a.delivery_id) : undefined;
          const deliveryB = b.delivery_id ? confirmationIndexes.deliveriesById.get(b.delivery_id) : undefined;
          const completedA = new Date(deliveryA?.completed_at || a.created_at).getTime();
          const completedB = new Date(deliveryB?.completed_at || b.created_at).getTime();
          if (completedA !== completedB) return completedA - completedB;

          const contextA = manualOperationalContext(a);
          const contextB = manualOperationalContext(b);
          if (contextA.rank !== contextB.rank) return contextA.rank - contextB.rank;

          return contextA.routeName.localeCompare(contextB.routeName, 'pt-BR');
        }),
    [confirmationIndexes, ifoodPendingConfirmations, requestedRouteId],
  );

  // R99: informação local, não equivale a confirmação externa no portal.
  const readyForPortalCount = useMemo(() => pendingManualConfirmations.filter((item) =>
    (item.ifood_id || '').replace(/\D/g, '').length === 8 &&
    (item.confirmation_code || '').replace(/\D/g, '').length === 4,
  ).length, [pendingManualConfirmations]);

  const pendingOperationalCounts = useMemo(() => {
    const counts = { street: 0, prep: 0, post: 0, manual: 0 };

    pendingManualConfirmations.forEach((item) => {
      counts[manualOperationalContext(item).key] += 1;
    });

    return counts;
  }, [pendingManualConfirmations, confirmationIndexes]);

  const resolvedManualConfirmations = useMemo(
    () =>
      ifoodPendingConfirmations
        .filter((item) => item.status === 'resolved')
        .filter((item) => !requestedRouteId || item.route_id === requestedRouteId)
        .sort(
          (a, b) =>
            new Date(b.resolved_at || b.updated_at || b.created_at).getTime() -
            new Date(a.resolved_at || a.updated_at || a.created_at).getTime(),
        ),
    [ifoodPendingConfirmations, requestedRouteId],
  );

  const visibleManualConfirmations = (manualView === 'pending'
    ? pendingManualConfirmations
    : resolvedManualConfirmations).filter((item) => {
    const tokens = normalize(manualSearch.trim()).split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const fields = normalize([item.customer_name, item.order_id, item.ifood_id, item.confirmation_code]
      .filter(Boolean).join(' '));
    return tokens.every((token) => fields.includes(token));
  });

  const CODE_REVIEW_MARKER='[iFood] Último código informado não funcionou. Conferir novamente com o cliente.';

  // O estado React é visual. A trava síncrona evita duplo clique antes do re-render.
  const withManualLock = async (id: string, action: () => Promise<void>) => {
    if (manualBusyRef.current.has(id)) return;
    manualBusyRef.current.add(id);
    setManualBusyIds((current) => new Set(current).add(id));
    try {
      await action();
    } finally {
      manualBusyRef.current.delete(id);
      setManualBusyIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };

  const markManualResolved = (item: IfoodPendingConfirmation) => withManualLock(item.id, async () => {
    try {
      await vibrate(ImpactStyle.Medium);
      const delivery=item.delivery_id?confirmationIndexes.deliveriesById.get(item.delivery_id):undefined;
      const customer=delivery?.customer_id?confirmationIndexes.customersById.get(delivery.customer_id):undefined;
      const code=orderConfirmationCode(item.confirmation_code||delivery?.confirmation_code);
      const resolvedAt = new Date().toISOString();
      const writes: Promise<unknown>[] = [
        updateIfoodPendingConfirmation(item.id, {
          status: 'resolved',
          resolved_at: resolvedAt,
          note:'Confirmado externamente no iFood.',
        }),
      ];
      if(customer&&code.length===4){
        const cleanObservation=(customer.observation||'').replace(CODE_REVIEW_MARKER,'').replace(/\s{2,}/g,' ').trim();
        writes.push(updateCustomer(customer.id,{
          last_confirmation_code:code,
          observation:cleanObservation||undefined,
        }));
      }
      if(delivery && !delivery.completed) {
        // 'Confirmado no iFood' é a confirmação HUMANA de entrega. A baixa
        // usa as mesmas travas de rota/Firestore do card operacional.
        await updateDelivery(delivery.id,{completed:true});
      }
      await Promise.all(writes);
      toast.success('Confirmado no iFood.',{description:code.length===4?'Código validado e mantido como referência do cliente.':undefined});
    } catch {
      toast.error('Não foi possível concluir a pendência.');
    }
  });

  const markInvalidCode = (item:IfoodPendingConfirmation) => withManualLock(item.id, async () => {
    try{
      await vibrate(ImpactStyle.Medium);
      const delivery=item.delivery_id?confirmationIndexes.deliveriesById.get(item.delivery_id):undefined;
      const customer=delivery?.customer_id?confirmationIndexes.customersById.get(delivery.customer_id):undefined;
      if(delivery?.confirmation_code){
        await updateDelivery(delivery.id,{confirmation_code:undefined});
      }
      if(customer){
        const current=(customer.observation||'').trim();
        const observation=current.includes(CODE_REVIEW_MARKER)
          ? current
          : [current,CODE_REVIEW_MARKER].filter(Boolean).join(' · ');
        await updateCustomer(customer.id,{
          last_confirmation_code:undefined,
          observation,
        });
      }
      await updateIfoodPendingConfirmation(item.id,{
        status:'resolved',
        resolved_at:new Date().toISOString(),
        confirmation_code:undefined,
        note:'Código informado não funcionou; entrega mantida concluída e código marcado para revisão.',
      });
      toast.warning('Código marcado como inválido.',{description:'A entrega continua concluída. Na próxima vez o app pedirá para conferir o código com o cliente.'});
    }catch{
      toast.error('Não foi possível registrar o código inválido.');
    }
  });

  const restoreManualPending = (item: IfoodPendingConfirmation) => withManualLock(item.id, async () => {
    try {
      await vibrate(ImpactStyle.Light);
      await updateIfoodPendingConfirmation(item.id, {
        status: 'pending',
        resolved_at: undefined,
      });
      toast.success('Pendência restaurada para a fila.');
    } catch {
      toast.error('Não foi possível restaurar a pendência.');
    }
  });

  const permanentlyDeleteManual = (item: IfoodPendingConfirmation) => {
    setPendingDeleteManual(item);
  };

  const confirmPermanentDeleteManual = async () => {
    if (!pendingDeleteManual || deletingManual) return;

    setDeletingManual(true);
    try {
      await vibrate(ImpactStyle.Medium);
      await deleteIfoodPendingConfirmation(pendingDeleteManual.id);
      toast.success('Histórico excluído definitivamente.');
      setPendingDeleteManual(null);
    } catch {
      toast.error('Não foi possível excluir o histórico.');
    } finally {
      setDeletingManual(false);
    }
  };

  const normalizePendingKey = (value?: string) =>
    (value || '').replace(/\D/g, '');

  const parsePendingBatch = (text: string): IfoodPendingConfirmation[] => {
    const now = new Date().toISOString();

    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const parts = line
          .split(/[;|\t]/)
          .map((part) => part.trim())
          .filter(Boolean);

        const joined = parts.join(' ');
        const tokens = joined.match(/\b\d{4,8}\b/g) || [];
        const ifoodId = tokens.find((token) => token.length === 8) || '';
        const shortTokens = tokens.filter(
          (token) => token.length === 4 || token.length === 5,
        );
        const orderId = shortTokens[0] || '';
        const confirmationCode =
          shortTokens.find((token) => token.length === 4 && token !== orderId) || '';
        const customerName =
          parts.find((part) => !/\d/.test(part) && part.length >= 2) || '';

        return {
          id: `ifood-pending-${Date.now()}-${index}-${Math.random()
            .toString(36)
            .slice(2, 7)}`,
          order_id: orderId || undefined,
          ifood_id: ifoodId || undefined,
          confirmation_code: confirmationCode || undefined,
          customer_name: customerName || undefined,
          status: 'pending',
          source_kind: 'manual',
          created_at: now,
          updated_at: now,
        } satisfies IfoodPendingConfirmation;
      });
  };

  const savePendingBatch = async () => {
    if (batchSavingRef.current) return;
    batchSavingRef.current = true;
    try {
    await performPendingBatch();
    } finally {
      batchSavingRef.current = false;
    }
  };

  const performPendingBatch = async () => {
    const parsed = parsePendingBatch(batchText);

    if (!parsed.length) {
      toast.error('Cole pelo menos uma linha.');
      return;
    }

    // A fila externa é o contrato de deduplicação da confirmação.
    // Uma Delivery já existente NÃO pode impedir o cadastro de uma
    // confirmação esquecida: esse é justamente um dos usos do lote manual.
    const existingIds = new Set(
      ifoodPendingConfirmations
        .map((item) => item.ifood_id)
        .filter(Boolean)
        .map((value) => normalizePendingKey(value)),
    );

    const existingOrders = new Set(
      ifoodPendingConfirmations
        .map((item) => item.order_id)
        .filter(Boolean)
        .map((value) => normalizePendingKey(value)),
    );

    const unique = parsed
      .filter((item) => {
        const idKey = normalizePendingKey(item.ifood_id);
        const orderKey = normalizePendingKey(item.order_id);

        if (idKey && existingIds.has(idKey)) return false;
        if (orderKey && existingOrders.has(orderKey)) return false;

        if (idKey) existingIds.add(idKey);
        if (orderKey) existingOrders.add(orderKey);
        return true;
      })
      .map((item) => {
        const idKey = normalizePendingKey(item.ifood_id);
        const orderKey = normalizePendingKey(item.order_id);

        const linkedDelivery = confirmationIndexes.findLinkedDelivery(idKey, orderKey);

        if (!linkedDelivery) return item;

        const linkedRoute = linkedDelivery.route_id
          ? confirmationIndexes.routesById.get(linkedDelivery.route_id)
          : undefined;
        const linkedCustomer = confirmationIndexes.customersById.get(linkedDelivery.customer_id);

        return {
          ...item,
          delivery_id: linkedDelivery.id,
          route_id: linkedRoute?.id,
          route_name: linkedRoute?.name,
          customer_name:
            item.customer_name ||
            linkedDelivery.customer_name ||
            linkedCustomer?.name,
          source_kind: linkedRoute ? 'route' : 'manual',
        } satisfies IfoodPendingConfirmation;
      });

    if (!unique.length) {
      toast.info('Essas pendências já estão cadastradas.');
      return;
    }

    setIsBatchSaving(true);

    try {
      await addIfoodPendingConfirmations(unique);
      toast.success(
        `${unique.length} pendência${unique.length === 1 ? '' : 's'} adicionada${
          unique.length === 1 ? '' : 's'
        }.`,
      );
      setBatchText('');
      setIsBatchOpen(false);
    } catch {
      toast.error('Não foi possível salvar as pendências.');
    } finally {
      setIsBatchSaving(false);
    }
  };

  const vibrate = async (style: ImpactStyle) => {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await Haptics.impact({ style });
    } catch {
      // Feedback tátil não pode impedir a confirmação ou abertura do portal.
    }
  };

  const copyValue = async (value: string, label: string) => {
    if (!value) {
      toast.error(`${label} não informado.`);
      return;
    }

    try {
      await vibrate(ImpactStyle.Light);
      await writeClipboardText(value);
      toast.success(`${label} copiado.`);
    } catch {
      toast.error(`Não foi possível copiar ${label.toLowerCase()}.`);
    }
  };

  const openPortal = async (delivery: Delivery, code: string, ifoodId: string) => {
    await vibrate(ImpactStyle.Medium);

    if (ifoodId) {
      try {
        await writeClipboardText(ifoodId);
      } catch {
        // O portal mantém botões manuais de cópia.
      }
    }

    router.replace(
      `/confirmar?orderId=${encodeURIComponent(ifoodId)}&code=${encodeURIComponent(
        code,
      )}&deliveryId=${encodeURIComponent(delivery.id)}&returnTo=${encodeURIComponent(confirmationReturn)}`,
    );
  };

  return (
    <div className="dfl-page">
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <button
          onClick={() => router.replace('/mais')}
          className="dfl-icon-button"
          aria-label="Voltar"
        >
          <ChevronLeft size={20} />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-black text-red-400">
            Operação iFood
          </p>
          <h1 className="break-words font-heading text-lg font-black leading-tight text-zinc-50 sm:text-xl">
            Central de Confirmações
          </h1>
        </div>

        <div className="flex items-center justify-end gap-2">
        <button
          onClick={() =>
            router.replace(
              `/confirmar?returnTo=${encodeURIComponent(confirmationReturn)}`,
            )
          }
          className="flex h-10 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-[11px] font-black text-zinc-200 active:scale-95"
        >
          <ExternalLink size={14} />
          <span className="max-[519px]:sr-only">Portal</span>
        </button>
        <CreateAction compact label="Nova pendência" onClick={()=>setIsBatchOpen(true)} tone="rose" kind="shield"/>
        </div>
      </header>

      <details className="rounded-2xl border border-red-500/15 bg-red-500/[.04] px-3.5 text-[11px] leading-relaxed text-zinc-400">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-black text-zinc-200"><ShieldCheck size={15} className="shrink-0 text-red-400" />Como a fila funciona</summary>
        <p className="pb-3">
          A central organiza os pedidos que ainda estão abertos no DFL. Confirme IDs e códigos durante a rota.
          Abrir o portal não marca uma confirmação externa como concluída nem dá baixa no DFL.
        </p>
      </details>

      <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDateKey((key) => shiftDateKey(key, -1))}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 active:scale-95"
            aria-label="Dia anterior"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            type="button"
            onClick={() => setSelectedDateKey(dateKey(new Date()))}
            className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/15 bg-red-500/[0.06] px-3 text-xs font-black text-red-300 active:scale-[0.99]"
            aria-label="Voltar para hoje"
          >
            <CalendarDays size={15} />
            {selectedDateLabel}
          </button>

          <button
            type="button"
            onClick={() => setSelectedDateKey((key) => shiftDateKey(key, 1))}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-400 active:scale-95"
            aria-label="Próximo dia"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2">
        <Metric
          icon={TimerReset}
          label="Aguardando"
          value={metrics.pending}
          tone="text-amber-400"
        />
        <Metric
          icon={AlertTriangle}
          label="Sem código"
          value={metrics.withoutCode}
          tone="text-red-400"
        />
        <Metric
          icon={CheckCircle2}
          label="Concluídos"
          value={metrics.completed}
          tone="text-emerald-400"
        />
      </div>

      {requestedRouteId && (
        <div className="rounded-[24px] border border-sky-500/20 bg-sky-500/[.055] p-4">
          <p className="text-[11px] font-black text-sky-400">
             Rota selecionada · confirmações
          </p>
          <div className="mt-1 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-zinc-100">
                {requestedRouteName || 'Rota selecionada'}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                {queue.length} pedido{queue.length === 1 ? '' : 's'} operacional{queue.length === 1 ? '' : 'is'} nesta rota · podem ser conferidos durante a entrega
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.replace(`/confirmacoes?date=${encodeURIComponent(selectedDateKey)}`)}
              className="shrink-0 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-[11px] font-black text-zinc-400"
            >
              Ver todas
            </button>
          </div>
        </div>
      )}

      {queue.some((item) => item.confirmation.ready) && (
        <p role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] px-3 py-2 text-[11px] font-semibold text-emerald-200">
          ID e código disponíveis: você pode abrir o portal iFood agora, sem finalizar a rota. A confirmação externa continua manual.
        </p>
      )}
      <div className="relative">
        <Search
          size={16}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600"
        />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Buscar pedido, cliente, ID ou código"
          placeholder="Pedido, ID ou código"
          className="dfl-search pl-11 pr-16 focus:border-red-500/50"
        />
        {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca de confirmações" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-2 text-[11px] font-bold text-red-300">Limpar</button>}
      </div>

      <nav aria-label="Estado das confirmações" className="flex gap-2 overflow-x-auto no-scrollbar">
        {(
          [
            ['all', 'Todos'],
            ['ready', 'Prontos'],
            ['missing_code', 'Sem código'],
            ['missing_id', 'Sem ID'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold ${
              filter === value
                ? 'border-red-500/40 bg-red-500/10 text-red-400'
                : 'border-zinc-800 bg-zinc-900/45 text-zinc-500'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {ifoodPendingConfirmations.length > 0 && (
        <section aria-label="Confirmações externas do iFood" className="space-y-2 rounded-[24px] border border-zinc-800/90 bg-zinc-900/25 p-2.5">
          <button type="button" aria-expanded={manualSectionOpen} aria-controls="r282-external-confirmations"
            onClick={() => setManualSectionOpen((value) => !value)}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1 text-left transition-colors active:bg-zinc-800/50">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-red-500/10 text-red-300"><ShieldCheck size={17}/></span>
            <span className="min-w-0 flex-1"><strong className="block text-[13px] font-black text-zinc-100">Portal iFood · confirmações</strong><small className="block text-[11px] text-zinc-500">{pendingManualConfirmations.length} {pendingManualConfirmations.length===1?'pendente':'pendentes'} · {resolvedManualConfirmations.length} no histórico</small></span>
            <ChevronDown size={17} className={`shrink-0 text-zinc-400 transition-transform ${manualSectionOpen ? 'rotate-180' : ''}`}/>
          </button>
          {manualSectionOpen && <div id="r282-external-confirmations" className="space-y-3 border-t border-zinc-800/80 pt-3">
          <div className="flex items-end justify-between gap-3 px-1">
            <div>
              <p className="text-[11px] font-black text-red-400">
                Confirmação externa
              </p>
              <h2 className="mt-1 text-sm font-black text-zinc-100">
                Pendências do portal iFood
              </h2>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-600">
                Código coletado não significa pedido confirmado no portal.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-black text-zinc-400">
              {readyForPortalCount} pronto{readyForPortalCount === 1 ? '' : 's'} para abrir · {pendingManualConfirmations.length} pendente{pendingManualConfirmations.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-1">
            <button
              type="button"
              onClick={() => setManualView('pending')}
              className={`rounded-xl px-3 py-2.5 text-xs font-black transition ${
                manualView === 'pending'
                  ? 'bg-red-500 text-white'
                  : 'text-zinc-500'
              }`}
            >
              Pendentes · {pendingManualConfirmations.length}
            </button>
            <button
              type="button"
              onClick={() => setManualView('resolved')}
              className={`rounded-xl px-3 py-2.5 text-xs font-black transition ${
                manualView === 'resolved'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-500'
              }`}
            >
              Histórico · {resolvedManualConfirmations.length}
            </button>
          </div>

          <div className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700/70 bg-zinc-950/60 px-3 focus-within:border-red-500/40">
            <Search size={15} className="shrink-0 text-zinc-500"/>
            <input type="search" aria-label="Buscar confirmação externa por cliente, pedido, ID ou código"
              placeholder="Cliente, pedido, ID ou código" value={manualSearch}
              onChange={(event) => setManualSearch(event.target.value)}
              className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 outline-none placeholder:text-zinc-600"/>
            {manualSearch && <button type="button" onClick={() => setManualSearch('')} aria-label="Limpar busca das confirmações externas" className="min-h-10 px-1 text-[11px] font-bold text-red-300">Limpar</button>}
          </div>
          <p role="status" className="px-1 text-[11px] text-zinc-500">{visibleManualConfirmations.length} registro{visibleManualConfirmations.length === 1 ? '' : 's'} nesta seleção · busca local</p>
          {manualView === 'pending' && (
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Na rua agora', pendingOperationalCounts.street, 'border-emerald-500/20 bg-emerald-500/[.06] text-emerald-300'],
                ['Preparando', pendingOperationalCounts.prep, 'border-amber-500/20 bg-amber-500/[.06] text-amber-300'],
                ['Pós-rota', pendingOperationalCounts.post, 'border-sky-500/20 bg-sky-500/[.06] text-sky-300'],
                ['Avulsos', pendingOperationalCounts.manual, 'border-zinc-800 bg-zinc-900/50 text-zinc-400'],
              ].map(([label, count, tone]) => (
                <div key={String(label)} className={`rounded-2xl border px-3 py-2 ${tone}`}>
                  <p className="text-[11px] font-black">{label}</p>
                  <p className="mt-1 text-lg font-black">{count}</p>
                </div>
              ))}
            </div>
          )}

          {manualView === 'pending' && visibleManualConfirmations.filter((item) => {
            const id=(item.ifood_id||'').replace(/\D/g,'');
            const code=(item.confirmation_code||'').replace(/\D/g,'');
            return id.length===8&&code.length===4;
          }).length > 1 && (
            <button
              type="button"
              onClick={() => {
                const first=visibleManualConfirmations.find((item)=>{
                  const id=(item.ifood_id||'').replace(/\D/g,'');
                  const code=orderConfirmationCode(item.confirmation_code);
                  return id.length===8&&code.length===4;
                });
                if(!first)return;
                router.replace(`/confirmar?orderId=${encodeURIComponent((first.ifood_id||'').replace(/\D/g,''))}&code=${encodeURIComponent(orderConfirmationCode(first.confirmation_code))}&pendingId=${encodeURIComponent(first.id)}&returnTo=${encodeURIComponent(confirmationReturn)}`);
              }}
              className="mb-3 flex h-12 w-full items-center justify-between rounded-2xl border border-sky-500/25 bg-sky-500/[.08] px-4 text-left active:scale-[.99]"
            >
              <span><span className="block text-[11px] font-black text-sky-400">Modo sequencial</span><span className="mt-0.5 block text-[11px] font-bold text-zinc-300">Confirmar pendências prontas sem voltar à lista</span></span>
              <ChevronRight size={17} className="text-sky-400"/>
            </button>
          )}

          {visibleManualConfirmations.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-zinc-800 px-5 py-9 text-center">
              {manualView === 'pending' ? (
                <>
                  <CheckCircle2 size={28} className="mx-auto text-emerald-500/70" />
                  <p className="mt-3 text-sm font-black text-zinc-300">
                    {manualSearch ? 'Nenhuma confirmação encontrada' : 'Nenhuma confirmação pendente'}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-600">
                    Não há pedidos aguardando confirmação externa neste filtro.
                  </p>
                </>
              ) : (
                <>
                  <TimerReset size={28} className="mx-auto text-zinc-700" />
                  <p className="mt-3 text-sm font-black text-zinc-400">
                    {manualSearch ? 'Nenhum registro encontrado' : 'Histórico vazio'}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-600">
                    As pendências resolvidas aparecerão aqui.
                  </p>
                </>
              )}
            </div>
          ) : (
            visibleManualConfirmations.map((item) => {
              const ready =
                (item.ifood_id || '').replace(/\D/g, '').length === 8 &&
                (item.confirmation_code || '').replace(/\D/g, '').length === 4;
              const resolved = item.status === 'resolved';
              const operational = manualOperationalContext(item);

              return (
                <article
                  key={item.id}
                  className={`rounded-[24px] border p-4 ${
                    resolved
                      ? 'border-emerald-500/15 bg-emerald-500/[.035]'
                      : 'border-zinc-800 bg-zinc-900/45'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                        resolved
                          ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                          : 'border-red-500/20 bg-red-500/10 text-red-400'
                      }`}
                    >
                      {resolved ? <CheckCircle2 size={19} /> : <Smartphone size={19} />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate font-black text-zinc-100">
                          {item.customer_name || 'Pendência iFood'}
                        </p>
                        {resolved && (
                          <span className="shrink-0 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-black uppercase text-emerald-400">
                            Resolvida
                          </span>
                        )}
                      </div>
                      <p title={item.order_id || undefined} className="mt-1 truncate text-[11px] text-zinc-500">
                        {item.order_id
                          ? `Pedido #${compactOrderReference(item.order_id)}`
                          : 'Pedido sem número'}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-700">
                        {resolved
                          ? `Resolvida ${waitingLabel(item.resolved_at)}`
                          : `Criada ${waitingLabel(item.created_at)}`}
                      </p>

                      {!resolved && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full border px-2 py-1 text-[11px] font-black ${operational.tone}`}>
                            {operational.label}
                          </span>
                          <span className="max-w-[190px] truncate text-[11px] font-bold text-zinc-500">
                            {operational.routeName}
                            {operational.motoboy ? ` · ${operational.motoboy}` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => copyValue(item.ifood_id || '', 'ID do pedido')}
                      className="rounded-2xl border border-zinc-800 bg-zinc-950/55 p-3 text-left active:scale-[0.98]"
                    >
                      <span className="block text-[11px] font-black text-zinc-600">
                        ID iFood
                      </span>
                      <strong className="mt-1 block truncate font-mono text-xs text-zinc-200">
                        {item.ifood_id || 'Não informado'}
                      </strong>
                    </button>

                    <button
                      onClick={() => copyValue(item.confirmation_code || '', 'Código')}
                      className="rounded-2xl border border-zinc-800 bg-zinc-950/55 p-3 text-left active:scale-[0.98]"
                    >
                      <span className="block text-[11px] font-black text-zinc-600">
                        Código
                      </span>
                      <strong className="mt-1 block font-mono text-xs text-amber-400">
                        {item.confirmation_code || 'Pendente'}
                      </strong>
                    </button>
                  </div>

                  {!resolved ? (
                    <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
                      <div className="col-span-full empty:hidden"><CompletionReceiptNote deliveries={[item.delivery_id ? confirmationIndexes.deliveriesById.get(item.delivery_id) : undefined]} /></div>
                      <button
                        onClick={() =>
                          router.replace(
                            `/confirmar?orderId=${encodeURIComponent(
                              item.ifood_id || '',
                            )}&code=${encodeURIComponent(
                              item.confirmation_code || '',
                            )}&pendingId=${encodeURIComponent(
                              item.id,
                            )}&returnTo=${encodeURIComponent(confirmationReturn)}`,
                          )
                        }
                        className={`flex h-12 items-center justify-center gap-2 rounded-xl font-black active:scale-95 ${
                          ready
                            ? 'bg-red-500 text-white'
                            : 'border border-red-500/30 bg-red-500/10 text-red-400'
                        }`}
                      >
                        <ExternalLink size={15} />
                        {ready ? 'Confirmar no iFood' : 'Abrir portal'}
                      </button>

                      <button
                        type="button"
                        onClick={() => markInvalidCode(item)}
                        disabled={manualBusyIds.has(item.id)}
                        className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-400 active:scale-95 disabled:opacity-40"
                        aria-label="Código não funcionou"
                        title="Código não funcionou"
                      >
                        <AlertTriangle size={17} />
                      </button>

                      <button
                        type="button"
                        disabled={manualBusyIds.has(item.id)}
                        onClick={() => markManualResolved(item)}
                        className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 active:scale-95 disabled:cursor-wait disabled:opacity-40"
                        aria-label="Marcar como confirmado no iFood"
                        title="Marcar como confirmado no iFood"
                      >
                        <CheckCircle2 size={17} />
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                      <button
                        type="button"
                        onClick={() => restoreManualPending(item)}
                        disabled={manualBusyIds.has(item.id)}
                        className="flex h-12 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 font-black text-zinc-300 active:scale-95 disabled:opacity-40"
                      >
                        <TimerReset size={15} />
                        Restaurar para pendentes
                      </button>

                      <button
                        type="button"
                        onClick={() => permanentlyDeleteManual(item)}
                        className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 active:scale-95"
                        aria-label="Excluir definitivamente"
                        title="Excluir definitivamente"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
          </div>}
        </section>
      )}

      <section aria-label="Fila operacional de pedidos iFood" className="space-y-2 rounded-[24px] border border-zinc-800/90 bg-zinc-900/25 p-2.5">
        <button type="button" aria-expanded={operationalSectionOpen} aria-controls="r282-operational-confirmations"
          onClick={() => setOperationalSectionOpen((value) => !value)}
          className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1 text-left transition-colors active:bg-zinc-800/50">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300"><ShoppingBag size={17}/></span>
          <span className="min-w-0 flex-1"><strong className="block text-[13px] font-black text-zinc-100">Pedidos operacionais</strong><small className="block text-[11px] text-zinc-500">{queue.length} na seleção · não confirma automaticamente no iFood</small></span>
          <ChevronDown size={17} className={`shrink-0 text-zinc-400 transition-transform ${operationalSectionOpen ? 'rotate-180' : ''}`}/>
        </button>
        {operationalSectionOpen && <div id="r282-operational-confirmations" className="space-y-3 border-t border-zinc-800/80 pt-3">
        {queue.map(({ delivery, customer, confirmation, created }) => {
          const state = stateMeta[confirmation.state];
          const mode = getFulfillmentMode(delivery);
          const ModeIcon = mode === 'pickup' ? ShoppingBag : mode === 'counter' ? Store : Smartphone;
          const name = customer?.name || delivery.customer_name || 'Cliente não informado';

          return (
            <article
              key={delivery.id}
              className={`rounded-[24px] border bg-zinc-900/45 p-4 ${
                delivery.is_urgent ? 'border-red-500/35' : 'border-zinc-800'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-red-400">
                  <Smartphone size={19} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-black text-zinc-100">{name}</p>
                    {delivery.is_urgent && (
                      <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[11px] font-black uppercase text-red-400">
                        Urgente
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                    <span title={delivery.order_id || undefined} className="max-w-full truncate">{delivery.order_id ? `Pedido #${compactOrderReference(delivery.order_id)}` : 'Pedido sem número'}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <ModeIcon size={10} />
                      {fulfillmentLabel(delivery)}
                    </span>
                    <span>•</span>
                    <span>
                      {money(deliveryCustomerCharge(delivery))}
                      {deliveryIfoodSubsidy(delivery) > 0 ? ' cliente' : ''}
                    </span>
                  </div>
                </div>

                <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-zinc-500">
                  <Clock3 size={11} />
                  {waitingLabel(created)}
                </span>
              </div>

              <div className={`mt-4 rounded-2xl border p-3 ${state.className}`}>
                <p className="text-xs font-black">{state.label}</p>
                <p className="mt-0.5 text-[11px] opacity-80">{state.description}</p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  onClick={() => copyValue(confirmation.ifoodId, 'ID do pedido')}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950/55 p-3 text-left active:scale-[0.98]"
                >
                  <span className="block text-[11px] font-black text-zinc-600">
                    ID iFood
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <strong className="truncate font-mono text-xs text-zinc-200">
                      {confirmation.ifoodId || 'Não informado'}
                    </strong>
                    <Copy size={13} className="shrink-0 text-sky-400" />
                  </span>
                </button>

                <button
                  onClick={() => copyValue(confirmation.code, 'Código')}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950/55 p-3 text-left active:scale-[0.98]"
                >
                  <span className="block text-[11px] font-black text-zinc-600">
                    Código
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <strong className="truncate font-mono text-xs text-amber-400">
                      {confirmation.code || 'Pendente'}
                    </strong>
                    <Copy size={13} className="shrink-0 text-amber-400" />
                  </span>
                  {confirmation.state === 'missing_code' && (
                    <span className="mt-1 block text-[11px] text-amber-400/80">
                      Informe o código deste pedido, não um código anterior.
                    </span>
                  )}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                {confirmation.state === 'missing_id' || confirmation.state === 'missing_code' ? (
                  <button
                    onClick={() => router.push(withCurrentOperationalReturnTo(`/entregas/editar?id=${delivery.id}${deliveryDateSuffix}`,true))}
                    className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-500 font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.98] hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                  >
                    <Pencil size={15} />
                    {confirmation.state === 'missing_code' ? 'Registrar código' : 'Completar dados'}
                  </button>
                ) : (
                  <button
                    onClick={() =>
                      openPortal(delivery, confirmation.code, confirmation.ifoodId)
                    }
                    className={`flex h-12 items-center justify-center gap-2 rounded-xl font-black active:scale-95 ${
                      confirmation.ready
                        ? 'bg-red-500 text-white'
                        : 'border border-red-500/30 bg-red-500/10 text-red-400'
                    }`}
                  >
                    <ExternalLink size={15} />
                    {confirmation.ready ? 'Confirmar no iFood' : 'Abrir portal'}
                  </button>
                )}

                <button
                  onClick={() => router.push(withCurrentOperationalReturnTo(`/entregas/details?id=${delivery.id}${deliveryDateSuffix}`,true))}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400 active:scale-95"
                  aria-label="Abrir pedido"
                >
                  <Hash size={16} />
                </button>
              </div>
            </article>
          );
        })}

        {queue.length === 0 && (
          <div className="dfl-empty">
            <CheckCircle2 size={34} className="mx-auto text-emerald-500/70" />
            <h3 className="mt-4 font-heading text-base font-black text-zinc-200">
              Nenhuma pendência neste filtro
            </h3>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-zinc-600">
              Não há pedidos iFood pendentes para esta data e filtro.
            </p>
          </div>
        )}
        </div>}
      </section>


      {pendingDeleteManual && (
        <div
          className="fixed inset-0 z-[130] flex items-end bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:justify-center"
          onClick={() => !deletingManual && setPendingDeleteManual(null)}
        >
          <section
            className="w-full max-w-sm rounded-[28px] border border-zinc-800 bg-zinc-950 p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-[11px] font-black text-red-400">
              Excluir histórico
            </p>
            <h2 className="mt-2 text-lg font-black text-zinc-100">
              Remover esta confirmação?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-500">
              Essa ação remove a pendência do histórico do iFood e não pode ser desfeita.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={deletingManual}
                onClick={() => setPendingDeleteManual(null)}
                className="h-12 rounded-xl border border-zinc-800 text-sm font-bold text-zinc-400 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingManual}
                onClick={confirmPermanentDeleteManual}
                className="h-12 rounded-xl bg-red-500 text-sm font-black text-white disabled:opacity-50"
              >
                {deletingManual ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </section>
        </div>
      )}

      {isBatchOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-end bg-black/80 p-3 backdrop-blur-sm sm:items-center sm:justify-center"
          onClick={() => setIsBatchOpen(false)}
          role="presentation"
        >
          <div
            className="w-full max-w-lg rounded-[28px] border border-zinc-800 bg-zinc-950 p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-black text-red-400">
                  Cadastro em lote
                </p>
                <h2 className="mt-1 font-heading text-lg font-black text-zinc-100">
                  Adicionar pendências iFood
                </h2>
              </div>

              <button
                onClick={() => setIsBatchOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-zinc-500 active:scale-95"
                aria-label="Fechar cadastro em lote"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3">
              <p className="text-[11px] leading-relaxed text-zinc-500">
                Uma pendência por linha. Separe os campos por ponto e vírgula,
                barra vertical ou tabulação. Ex.:
                <span className="ml-1 font-mono text-zinc-300">
                  5463 ; 60873228 ; 1234 ; João
                </span>
              </p>
            </div>

            <textarea
              rows={8}
              value={batchText}
              onChange={(event) => setBatchText(event.target.value)}
              placeholder={'5463 ; 60873228 ; 1234 ; João\n5488 ; 12345678 ; 4321 ; Maria'}
              className="mt-4 w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 font-mono text-xs text-zinc-100 outline-none placeholder:text-zinc-700 focus:border-red-500/50"
            />

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  const read = await readClipboard();
                  if (read.state === 'empty') { toast.info('A área de transferência está vazia.'); return; }
                  if (read.state === 'unavailable') { toast.error('Não foi possível acessar a área de transferência.', { description: CLIPBOARD_MANUAL_HINT }); return; }
                  const merged = appendPasted(batchText, read.text);
                  if (merged.repeated) { toast.info('Este texto já está na caixa.'); return; }
                  setBatchText(merged.value);
                  toast.success('Texto colado.');
                }}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 text-xs font-black text-zinc-300 active:scale-95"
              >
                <ClipboardPaste size={15} />
                Colar
              </button>

              <button
                onClick={savePendingBatch}
                disabled={isBatchSaving}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-black text-zinc-950 active:scale-95 disabled:opacity-50"
              >
                <Plus size={15} />
                {isBatchSaving ? 'Salvando...' : 'Salvar pendências'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof TimerReset;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/45 p-3">
      <Icon size={15} className={tone} />
      <p className="mt-2 text-xl font-black text-zinc-100">{value}</p>
      <p className="mt-0.5 text-[11px] font-bold leading-tight text-zinc-600">{label}</p>
    </div>
  );
}
