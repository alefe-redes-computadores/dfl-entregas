'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Zap } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { Delivery } from '@/types';
import { botRecoveryStages } from '@/lib/integration/botRecoveryPolicy';
import { kickBotRecovery, recoveryReviewExplanation, reviewBotRecovery, type RecoveryReview } from '@/lib/integration/client/manualMessagingKick';
import { orderRecipient } from '@/lib/operation/order-contact-scope';
import { withCurrentOperationalReturnTo } from '@/lib/native/navigation';

/** MSG03/MSG06: telefone incluído depois não dispara nada sozinho. O Ligeiro explica, o servidor diz o que
 * ainda pode sair e o operador escolhe. Uma revisão já existente é reaproveitada: repetir gera o mesmo
 * identificador e o banco de mensagens recusa a duplicata. */
export function MessageRecoveryCard({ delivery, onFixPhone, onSent }: { delivery: Delivery; onFixPhone: () => void; onSent: () => void }) {
  const router = useRouter();
  const routes = useAppStore(state => state.routes), deliveries = useAppStore(state => state.deliveries), updateDelivery = useAppStore(state => state.updateDelivery);
  const [review, setReview] = useState<RecoveryReview | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [outcome, setOutcome] = useState('');
  const lock = useRef(false);
  // Pedidos do Site têm autorização e recuperação próprias no Site.
  if (delivery.source_system === 'dfl_site' || delivery.external_order_id) return null;
  const route = routes.find(item => item.id === delivery.route_id);
  const authorized = delivery.notify_whatsapp === true && delivery.manual_messaging_opt_in_v1 === true;
  const hasPhone = Boolean(orderRecipient(delivery));
  // Com um telefone fictício só para saber se o pedido ainda teria o que avisar.
  const possible = botRecoveryStages(hasPhone ? delivery : { ...delivery, phone: '(34) 99999-0000' }, route, deliveries, Date.now(), true);
  if (!possible.length) return null;

  const consult = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setOutcome(''); setSelected([]);
    try { setReview(await reviewBotRecovery(delivery.id)); } finally { lock.current = false; setBusy(false); }
  };
  const send = async () => {
    if (lock.current || !selected.length) return;
    lock.current = true; setBusy(true); setOutcome('');
    try {
      let revision = delivery.manual_contact_revision || '';
      if (!/^bot-v1-[A-Za-z0-9_-]{16,100}$/.test(revision)) {
        revision = 'bot-v1-' + crypto.randomUUID();
        await updateDelivery(delivery.id, { manual_contact_revision: revision }, undefined, delivery.updated_at);
      }
      const response = await kickBotRecovery(delivery.id, revision, selected);
      const results = response.results || [];
      const queued = results.filter(item => item.status === 'queued' || item.status === 'provider_accepted').length;
      const duplicate = results.filter(item => item.status === 'duplicate').length;
      setOutcome(response.status === 'processed' && results.length
        ? [queued ? `${queued} ${queued === 1 ? 'aviso na fila' : 'avisos na fila'}; recebimento ainda não confirmado.` : '', duplicate ? `${duplicate} já ${duplicate === 1 ? 'registrado' : 'registrados'} antes; nada foi repetido.` : ''].filter(Boolean).join(' ')
        : response.reason === 'consent_changed' ? 'O servidor ainda não recebeu a última alteração do pedido. Aguarde a sincronização e confira de novo; nada foi enviado.'
        : response.status === 'skipped' || response.status === 'off' ? 'Nada foi enviado. Confira os avisos disponíveis novamente.'
        : 'Resultado desconhecido. Confira o histórico antes de qualquer nova tentativa.');
      setReview(null); setSelected([]); onSent();
    } catch {
      setOutcome('Não foi possível salvar o pedido agora. Nada foi enviado.');
    } finally { lock.current = false; setBusy(false); }
  };

  const title = !hasPhone ? 'Falta um telefone para avisar o cliente.' : !authorized ? 'O cliente ainda não autorizou os avisos.' : 'Agora podemos avisar o cliente.';
  const text = !hasPhone ? 'Inclua o número neste pedido. Nenhum aviso antigo sai automaticamente.' : !authorized ? 'Registre a autorização no pedido para conferir o que ainda pode ser enviado.' : 'Confira quais mensagens ainda podem ser enviadas. Nada sai sem você confirmar.';
  const why = review && review.state !== 'reviewed' ? recoveryReviewExplanation(review) : null;
  return <section aria-label="Recuperação de avisos" className="rounded-2xl bg-emerald-500/[.07] p-4">
    <p className="flex items-center gap-2 text-xs font-black text-emerald-300"><Zap size={15} aria-hidden="true" />Ligeiro</p>
    <p className="mt-2 text-sm font-black text-zinc-50">{title}</p>
    <p className="mt-1 text-xs leading-relaxed text-zinc-400">{text}</p>
    {why && <div role="alert" className="mt-3 rounded-xl bg-amber-500/10 p-3"><p className="text-xs font-black text-amber-200">{why.title}</p><p className="mt-1 text-[11px] leading-relaxed text-zinc-300">{why.detail}</p><p className="mt-1 text-[11px] text-zinc-500">Pedido e autorização preservados.</p></div>}
    {review?.state === 'reviewed' && (review.stages.length ? <fieldset className="mt-3 space-y-1"><legend className="text-[11px] font-bold text-zinc-400">Disponíveis agora (até 3)</legend>
      {review.stages.map(stage => <label key={stage.eventType} className="flex min-h-11 items-center gap-2 text-xs text-zinc-100"><input type="checkbox" checked={selected.includes(stage.eventType)} disabled={busy || (!selected.includes(stage.eventType) && selected.length >= 3)} onChange={event => setSelected(current => event.target.checked ? [...current, stage.eventType] : current.filter(item => item !== stage.eventType))} />{stage.label}</label>)}
      <button type="button" disabled={busy || !selected.length} onClick={() => void send()} className="mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-xs font-black text-zinc-950 disabled:opacity-40">{busy ? 'Enviando…' : 'Autorizar envio'}</button>
    </fieldset> : <p role="status" className="mt-3 text-xs text-zinc-300">Nenhum aviso anterior disponível: já registrados, em andamento ou fora do momento.</p>)}
    {outcome && <p role="status" className="mt-3 text-xs font-bold text-zinc-200">{outcome}</p>}
    {hasPhone && authorized
      ? <button type="button" disabled={busy} onClick={() => void consult()} className="mt-1 flex min-h-11 items-center gap-2 text-xs font-black text-emerald-300 disabled:opacity-50">{busy && !selected.length ? 'Conferindo…' : why ? 'Tentar novamente' : review ? 'Conferir de novo' : 'Ver avisos disponíveis'}<ArrowRight size={14} aria-hidden="true" /></button>
      : <button type="button" onClick={!hasPhone ? onFixPhone : () => router.push(withCurrentOperationalReturnTo('/entregas/editar?id=' + encodeURIComponent(delivery.id), true))} className="mt-1 flex min-h-11 items-center gap-2 text-xs font-black text-emerald-300">{!hasPhone ? 'Incluir telefone' : 'Registrar autorização'}<ArrowRight size={14} aria-hidden="true" /></button>}
  </section>;
}
