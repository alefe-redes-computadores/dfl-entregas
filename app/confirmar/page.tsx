// app/confirmar/page.tsx
'use client';

import { writeClipboardText } from '@/lib/native/clipboard';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { useAppStore } from '@/store/useAppStore';
import { orderConfirmationCode } from '@/lib/operation/ifoodOrderCode';
import { CompletionReceiptNote } from '@/components/customers/ReceiveLaterChoice';
import { nextIfoodRouteConfirmation } from '@/lib/operation/ifood-direct-sequence';

const onlyDigits = (value: string, max: number) =>
  value.replace(/\D/g, '').slice(0, max);

const safeInternalReturnTo = (value: string | null) =>
  value && value.startsWith('/') && !value.startsWith('//')
    ? value
    : '/confirmacoes';

const IFOOD_CONFIRMATION_URL =
  'https://confirmacao-entrega-propria.ifood.com.br';

function ConfirmarContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialOrderId = useMemo(
    () => { const digits = (searchParams.get('orderId') || '').replace(/\D/g, ''); return digits.length === 8 ? digits : ''; },
    [searchParams]
  );
  const initialCode = useMemo(
    () => orderConfirmationCode(searchParams.get('code')),
    [searchParams]
  );
  const returnTo = safeInternalReturnTo(searchParams.get('returnTo'));
  const pendingId = searchParams.get('pendingId') || '';
  const deliveryId = searchParams.get('deliveryId') || '';

  const updatePendingConfirmation = useAppStore(
    (state) => state.updateIfoodPendingConfirmation,
  );
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const updateCustomer = useAppStore((state) => state.updateCustomer);
  const deliveries = useAppStore((state) => state.deliveries);
  const customers = useAppStore((state) => state.customers);

  const pendingConfirmations = useAppStore(
    (state) => state.ifoodPendingConfirmations,
  );

  const [orderId, setOrderId] = useState(initialOrderId);
  const [code, setCode] = useState(initialCode);
  const [copiedFirstValue, setCopiedFirstValue] = useState(false);
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const beginSubmit = () => {
    if (submittingRef.current) return false;
    submittingRef.current = true;
    setIsSubmitting(true);
    return true;
  };
  const endSubmit = () => {
    submittingRef.current = false;
    setIsSubmitting(false);
  };

  useEffect(() => {
    setOrderId(initialOrderId);
    setCode(initialCode);
    setCopiedFirstValue(false);
  }, [initialOrderId, initialCode]);

  useEffect(() => {
    if (initialOrderId.length !== 8 || copiedFirstValue) return;

    const copyInitialId = async () => {
      try {
        await writeClipboardText(initialOrderId);
        setCopiedFirstValue(true);
        toast.success('ID do pedido copiado', {
          description: 'Cole os 8 dígitos no portal do iFood.',
          duration: 2200,
        });
      } catch {
        // O botão manual permanece disponível caso o navegador negue clipboard.
      }
    };

    void copyInitialId();
  }, [copiedFirstValue, initialOrderId]);

  const vibrate = async (style: ImpactStyle) => {
    if (!Capacitor.isNativePlatform()) return;
    try { await Haptics.impact({ style }); } catch { /* Haptics nunca bloqueia confirmação. */ }
  };

  const copyToClipboard = async (value: string, label: string) => {
    if (!value) {
      toast.error(`${label} não informado.`);
      return;
    }

    try {
      await vibrate(ImpactStyle.Light);
      await writeClipboardText(value);
      toast.success(`${label} copiado.`);
    } catch { toast.error(`Não foi possível copiar ${label.toLowerCase()}.`); }
  };

  const leaveConfirmation = async () => {
    await vibrate(ImpactStyle.Light);
    router.replace(returnTo);
  };

  const CODE_REVIEW_MARKER =
    '[iFood] Último código informado não funcionou. Conferir novamente com o cliente.';

  const readyPending = (excludeId = '') => {
    const current = pendingConfirmations.find((item) => item.id === pendingId);
    return pendingConfirmations
      .filter((item) => {
        if (item.id === excludeId || (item.status || 'pending') !== 'pending') return false;
        if (current?.route_id && item.route_id !== current.route_id) return false;
        const id = (item.ifood_id || '').replace(/\D/g, '');
        const itemCode = orderConfirmationCode(item.confirmation_code);
        return id.length === 8 && itemCode.length === 4;
      })
      .sort((a,b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  };

  const completeLinkedIfoodDelivery = async (id?:string) => {
    if (!id) return;
    const current=useAppStore.getState().deliveries.find(item=>item.id===id);
    if (!current || (current.origin && current.origin!=='ifood')) throw new Error('Pedido iFood vinculado não encontrado.');
    if (current.completed) return; // idempotente; não baixa duas vezes
    if (current.fulfillment_mode==='pickup' && !current.pickup_ready_at)
      throw new Error('Marque a retirada como pronta antes de concluir.');
    // O store verifica rota real/iniciada, status e estado remoto transacional.
    await updateDelivery(id,{completed:true});
  };

  const goNextOrLeave = (resolvedId: string, message: string) => {
    const next = readyPending(resolvedId)[0];
    if (!next) {
      toast.success(message);
      router.replace(returnTo);
      return;
    }

    const nextId = (next.ifood_id || '').replace(/\D/g, '');
    const nextCode = orderConfirmationCode(next.confirmation_code);
    const remaining = readyPending(resolvedId).length;

    toast.success(message, {
      description: `${remaining} confirmação${remaining === 1 ? '' : 'ões'} pronta${remaining === 1 ? '' : 's'} na sequência.`,
    });

    router.replace(
      `/confirmar?orderId=${encodeURIComponent(nextId)}&code=${encodeURIComponent(nextCode)}&pendingId=${encodeURIComponent(next.id)}&returnTo=${encodeURIComponent(returnTo)}`,
    );
  };

  const confirmExternalAndLeave = async () => {
    if (!pendingId && !deliveryId) {
      await leaveConfirmation();
      return;
    }
    if (!beginSubmit()) return;
    try {
      await vibrate(ImpactStyle.Medium);
      if (!pendingId) {
        await completeLinkedIfoodDelivery(deliveryId);
        // A entrada direta (sem pendingId) também continua a sequência da rota.
        // Somente após clique humano "Funcionou" e baixa persistida no Firestore.
        const next=nextIfoodRouteConfirmation(useAppStore.getState().deliveries,deliveryId);
        if(next){
          const nextId=String(next.ifood_id||'').replace(/\D/g,'');
          const nextCode=orderConfirmationCode(next.confirmation_code);
          toast.success('Baixa confirmada. Próximo iFood da mesma rota preparado.');
          router.replace(`/confirmar?orderId=${encodeURIComponent(nextId)}&code=${encodeURIComponent(nextCode)}&deliveryId=${encodeURIComponent(next.id)}&returnTo=${encodeURIComponent(returnTo)}`);
        }else{
          toast.success('Confirmado no portal e baixa registrada no DFL.');
          router.replace(returnTo);
        }
        return;
      }
      const currentPending = pendingConfirmations.find((item) => item.id === pendingId);
      if (!currentPending || (currentPending.status || 'pending') !== 'pending') {
        toast.error('Pendência já resolvida ou indisponível.');
        return;
      }
      const delivery = currentPending?.delivery_id
        ? deliveries.find((item) => item.id === currentPending.delivery_id)
        : undefined;
      const customer = delivery?.customer_id
        ? customers.find((item) => item.id === delivery.customer_id)
        : undefined;
      const validCode = orderConfirmationCode(currentPending?.confirmation_code || code);
      await completeLinkedIfoodDelivery(currentPending.delivery_id);

      if (customer && validCode.length === 4) {
        const cleanObservation = (customer.observation || '')
          .replace(CODE_REVIEW_MARKER, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        await updateCustomer(customer.id, {
          last_confirmation_code: validCode,
          observation: cleanObservation || undefined,
        });
      }

      await updatePendingConfirmation(pendingId, {
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        note: 'Confirmado externamente no iFood.',
      });

      goNextOrLeave(pendingId, 'Confirmado no iFood. Próximo pedido preparado.');
    } catch (error) {
      toast.error('Não foi possível concluir a pendência.', {
        description: error instanceof Error ? error.message : 'Confira a conexão e tente novamente.',
      });
    } finally { endSubmit(); }
  };

  const invalidCodeAndContinue = async () => {
    if (!pendingId) {
      toast.error('Esta confirmação não está vinculada a uma pendência.');
      return;
    }
    if (!beginSubmit()) return;
    try {
      await vibrate(ImpactStyle.Heavy);
      const currentPending = pendingConfirmations.find((item) => item.id === pendingId);
      if (!currentPending || (currentPending.status || 'pending') !== 'pending') {
        toast.error('Pendência já resolvida ou indisponível.');
        return;
      }
      const delivery = currentPending?.delivery_id
        ? deliveries.find((item) => item.id === currentPending.delivery_id)
        : undefined;
      const customer = delivery?.customer_id
        ? customers.find((item) => item.id === delivery.customer_id)
        : undefined;

      if (delivery?.confirmation_code) {
        await updateDelivery(delivery.id, { confirmation_code: undefined });
      }

      if (customer) {
        const currentObservation = (customer.observation || '').trim();
        const observation = currentObservation.includes(CODE_REVIEW_MARKER)
          ? currentObservation
          : [currentObservation, CODE_REVIEW_MARKER].filter(Boolean).join(' · ');

        await updateCustomer(customer.id, {
          last_confirmation_code: undefined,
          observation,
        });
      }

      await updatePendingConfirmation(pendingId, {
        status: 'resolved',
        resolved_at: new Date().toISOString(),
        confirmation_code: undefined,
        note: 'Código não funcionou no portal; conferir novamente com o cliente na próxima entrega.',
      });

      goNextOrLeave(pendingId, 'Código inválido registrado. Próximo pedido preparado.');
    } catch {
      toast.error('Não foi possível registrar o código inválido.');
    } finally { endSubmit(); }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950">
      <div className="border-b border-zinc-800 bg-zinc-950/95 px-4 pb-3 pt-[calc(max(var(--dfl-safe-top),var(--dfl-native-statusbar-fallback))+12px)] backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <button
            onClick={leaveConfirmation}
            aria-label="Voltar"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300 active:scale-95"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black text-red-400">
              Confirmação iFood
            </p>
            <h1 className="truncate font-heading text-base font-black text-zinc-50">
              Portal do entregador
            </h1>
          </div>

          {(orderId || code) && (
            <span className="flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-black text-emerald-400">
              <ShieldCheck size={12} />
              Dados carregados
            </span>
          )}
        </div>

        {(orderId || code) && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => copyToClipboard(orderId, 'ID do pedido')}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3 text-left active:scale-[0.98]"
            >
              <span className="block text-[11px] font-black text-zinc-500">
                ID do pedido
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <strong className="truncate font-mono text-sm text-zinc-100">
                  {orderId || 'Não informado'}
                </strong>
                <Copy size={14} className="shrink-0 text-sky-400" />
              </span>
            </button>

            <button
              onClick={() => copyToClipboard(code, 'Código do cliente')}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3 text-left active:scale-[0.98]"
            >
              <span className="block text-[11px] font-black text-zinc-500">
                Código do cliente
              </span>
              <span className="mt-1 flex items-center justify-between gap-2">
                <strong className="truncate font-mono text-sm text-amber-400">
                  {code || 'Pendente'}
                </strong>
                <Copy size={14} className="shrink-0 text-amber-400" />
              </span>
            </button>
          </div>
        )}

        <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/45 px-3 py-2">
          <p className="text-[11px] leading-relaxed text-zinc-500">
            O ID de 8 dígitos é preparado e copiado ao abrir. O código também fica pronto acima.
            Como o portal do iFood roda em outro domínio, o navegador não permite que o DFL
            preencha os campos internos sozinho.
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.open(IFOOD_CONFIRMATION_URL, '_blank', 'noopener,noreferrer')}
              className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-[11px] font-black text-zinc-300 active:scale-95"
              title="Abrir fora do DFL caso o portal não carregue incorporado"
            >
              <ExternalLink size={12} />
              Externo
            </button>
            <button
              onClick={leaveConfirmation}
              className="flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-black text-emerald-400 active:scale-95"
            >
              <CheckCircle2 size={12} />
              Voltar
            </button>
          </div>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col bg-white">
        {(pendingId || deliveryId) && (
        <div className="relative z-10 shrink-0 border-b border-zinc-800 bg-zinc-950 px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-black text-zinc-500">Resultado no portal</p>
            {readyPending(pendingId).length > 0 && (
              <span className="flex items-center gap-1 text-[11px] font-black text-sky-400">
                +{readyPending(pendingId).length} na sequência <ChevronRight size={11}/>
              </span>
            )}
          </div>
          <CompletionReceiptNote deliveries={[useAppStore.getState().deliveries.find(item => item.id === deliveryId)]} />
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              onClick={confirmExternalAndLeave}
              disabled={isSubmitting}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 text-xs font-black text-zinc-950 active:scale-[0.98]"
            >
              <CheckCircle2 size={15} />
              {isSubmitting ? 'Registrando...' : 'Funcionou · próximo'}
            </button>
            <button
              type="button"
              onClick={invalidCodeAndContinue}
              disabled={isSubmitting}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 text-[11px] font-black text-amber-300 active:scale-[0.98]"
              title="Código não funcionou"
              aria-label="Código não funcionou"
            >
              <AlertTriangle size={15}/>
              Código errado
            </button>
          </div>
        </div>
      )}

      <iframe
          key={`${pendingId || deliveryId || 'portal'}-${orderId}-${code}`}
          src={IFOOD_CONFIRMATION_URL}
          className="min-h-0 w-full flex-1 border-none"
          title="Confirmação iFood"
          sandbox="allow-scripts allow-same-origin allow-forms"
        />
      </div>
    </div>
  );
}

export default function ConfirmarEntregasPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 flex items-center justify-center bg-zinc-950 text-sm text-zinc-500">
          Abrindo confirmação...
        </div>
      }
    >
      <ConfirmarContent />
    </Suspense>
  );
}
