'use client';

import { useRef, useState } from 'react';
import { QrCode } from 'lucide-react';
import type { Delivery } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { isSuperadminUid } from '@/lib/access/roles';
import { toast } from '@/lib/operational-toast';
import { amountBR } from '@/lib/format-money';
import { isCancelledSiteDelivery, isSitePixAwaitingAdvance } from '@/lib/integration/site-order';
import { deliveryCustomerCharge, deriveDeliveryPaymentState } from '@/lib/delivery-finance';
import { canConfirmPixReceipt, canRequestPixNoticeFor } from '@/lib/operation/pix-receipt';

/** Conferência de Pix em dois toques, sem sair do contexto (ficha e card expandido). */
export function PixReceiptCheck({ delivery, privacy = false }: { delivery: Delivery; privacy?: boolean }) {
  const isTrackingOwner = isSuperadminUid(useAppStore((state) => state.user?.uid));
  const updateDelivery = useAppStore((state) => state.updateDelivery);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  if (!canConfirmPixReceipt(delivery, isTrackingOwner)) return null;
  const canRequestPixNotice = canRequestPixNoticeFor(delivery);
  // Pix na entrega é o normal: conferência discreta. Destaque só para antecipado ou chave copiada.
  const needsAttention = isSitePixAwaitingAdvance(delivery) || Boolean(delivery.site_pix_key_copied_at || delivery.site_pix_informed_at);
  const charge = privacy ? 'R$ •••' : `R$ ${amountBR(deliveryCustomerCharge(delivery))}`;

  const confirmPixReceipt = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const requestNotice = canRequestPixNotice;
      const latest = useAppStore.getState().deliveries.find((d) => d.id === delivery.id);
      if (!latest || latest.fulfillment_mode === 'external_delivery' || latest.updated_at !== delivery.updated_at || latest.payment_method !== 'pix' || deriveDeliveryPaymentState(latest) === 'paid' || isCancelledSiteDelivery(latest) || latest.payment_splits?.length) {
        setOpen(false); toast.warning('O pedido mudou. Confira os dados antes de confirmar.'); return;
      }
      await updateDelivery(delivery.id,{is_paid:true,payment_state:'paid',pix_confirmation_notify_requested:requestNotice});
      setOpen(false); toast.success('Pix registrado. Confira a sincronização e o aviso na auditoria.');
    } catch (error) {
      toast.error('Não foi possível registrar o Pix.', { description: error instanceof Error ? error.message : 'Confira o estado do pedido antes de tentar novamente.' });
    } finally { lock.current = false; setBusy(false); }
  };

  return (
    <div data-no-card-swipe="true" onClick={(event) => event.stopPropagation()}>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={needsAttention
          ? 'flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[.07] px-3 text-xs font-bold text-amber-200'
          : 'flex min-h-11 w-full items-center justify-center gap-2 px-3 text-xs font-semibold text-zinc-400'}>
          <QrCode size={15} aria-hidden="true" />{delivery.site_pix_informed_at ? 'Cliente avisou que pagou · conferir' : delivery.site_pix_key_copied_at ? 'Chave Pix copiada · conferir' : 'Conferir pagamento'}
        </button>
      ) : (
        <div className="space-y-3 rounded-xl border border-amber-500/20 bg-amber-500/[.05] p-3">
          <p className="text-xs text-zinc-200">Confirme somente após verificar o crédito de {charge} na conta.</p>
          {canRequestPixNotice && <p className="text-xs text-zinc-400">O aviso segue a autorização já registrada no pedido.</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className="min-h-11 rounded-xl border border-zinc-700 text-xs text-zinc-200">Cancelar</button>
            <button type="button" disabled={busy} onClick={() => void confirmPixReceipt()} className="min-h-11 rounded-xl bg-emerald-500 px-2 text-xs font-black text-zinc-950">{busy ? 'Registrando…' : 'Confirmar recebimento'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
