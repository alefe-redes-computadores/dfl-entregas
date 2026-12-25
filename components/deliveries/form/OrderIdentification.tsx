'use client';
import { CheckCircle2, Hash, Info, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { OrderIdentifierSheet } from '@/components/deliveries/OrderIdentifierSheet';
import type { OrderOrigin } from '@/types';

type Props = {
  origin: OrderOrigin;
  dflLogistics: boolean;
  orderId: string;
  onOrderId: (value: string) => void;
  ifoodId: string;
  onIfoodId: (value: string) => void;
  code: string;
  onCode: (value: string) => void;
  /** Ações próprias de uma das telas (lote iFood, sugestão 99Food). */
  children?: React.ReactNode;
};

const field = 'h-14 w-full rounded-full border bg-transparent px-5 text-zinc-100 placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none';
const heading = (note: string) => <><h2 className="mb-1 flex items-center gap-2 text-sm font-bold text-zinc-50"><Hash size={18} className="text-violet-300" aria-hidden="true" />Identificação do pedido</h2><p className="mb-3 text-[11px] text-zinc-500">{note}</p></>;
const hint = (label: string, help: string) => <div className="flex items-center justify-between px-1"><label className="text-[11px] font-semibold text-zinc-400">{label}</label><button type="button" aria-label={help} onClick={() => toast.info(help)} className="text-zinc-500 hover:text-sky-400"><Info size={12} /></button></div>;

/** Identificadores do pedido de plataforma: a mesma composição no cadastro e na edição. */
export function OrderIdentification({ origin, dflLogistics, orderId, onOrderId, ifoodId, onIfoodId, code, onCode, children }: Props) {
  if (origin === 'ifood') return (
    <section id="dfl-delivery-order" className="animate-in fade-in">{heading('iFood · número do pedido, ID e código de confirmação.')}<div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-bold text-emerald-400">Nº Pedido*</label>
        <input type="text" inputMode="numeric" placeholder="Ex: 5463" maxLength={5} value={orderId} onChange={event => onOrderId(event.target.value.replace(/\D/g, '').slice(0, 5))} className={`${field} border-zinc-700 text-base font-bold tabular-nums`} required />
      </div>
      <div className="relative flex flex-col gap-1.5">
        {hint('ID Pedido', 'ID do Pedido: 8 dígitos do iFood')}
        <input type="text" inputMode="numeric" placeholder="Ex: 60873228" maxLength={8} value={ifoodId} onChange={event => onIfoodId(event.target.value.replace(/\D/g, '').slice(0, 8))} className={`${field} text-sm tabular-nums ${ifoodId.length > 0 && ifoodId.length < 8 ? 'border-amber-500' : 'border-zinc-700'}`} />
      </div>
      <div className="relative col-span-2 flex flex-col gap-1.5">
        {hint('Código de confirmação', 'Código: 4 dígitos informados pelo cliente')}
        <input type="text" inputMode="numeric" placeholder="Ex: 1234" maxLength={4} value={code} onChange={event => onCode(event.target.value.replace(/\D/g, '').slice(0, 4))} className={`${field} font-mono text-sm font-bold tracking-widest ${code.length > 0 && code.length < 4 ? 'border-amber-500' : 'border-zinc-700'}`} />
      </div>
    </div>
    <OrderIdentifierSheet platform="iFood" fields={[{ key: 'number', label: 'Número do pedido', length: 4, max: 5, value: orderId }, { key: 'id', label: 'ID do pedido iFood', length: 8, max: 8, value: ifoodId }]}
      onConfirm={values => { onOrderId(values.number ?? ''); onIfoodId(values.id ?? ''); }} />
    {orderId.length >= 4 && ifoodId.length === 8 && <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-emerald-300"><CheckCircle2 size={14} aria-hidden="true" />Formato completo · confira no pedido original</p>}
    {children}
    </section>
  );
  if (origin === 'keeta') return (
    <section id="dfl-delivery-order" className="animate-in fade-in">{heading('Keeta · número comercial, sem ID nem código de confirmação iFood.')}
      <label className="mt-3 flex flex-col gap-1.5 text-[11px] font-bold text-zinc-200">Número do pedido*
        <input type="text" inputMode="text" autoCapitalize="characters" maxLength={40} value={orderId} onChange={event => onOrderId(event.target.value.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40))} placeholder="Ex.: K-12345" className={`${field} border-zinc-700 font-mono text-sm font-black`} required />
      </label>
      <p className="mt-3 text-[10px] leading-relaxed text-violet-200">{dflLogistics ? 'Entrega DFL selecionada: confirme rota, endereço e valor.' : 'Entrega parceira selecionada: sem rota DFL.'} Confirme as bebidas no pedido original.</p>
      {children}
    </section>
  );
  if (origin === 'food99') return (
    <section id="dfl-delivery-order" className="animate-in fade-in">{heading('99Food · número comercial de quatro ou seis dígitos. Não existe código iFood.')}
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-amber-200">Nº do pedido*</span>
        <input type="text" inputMode="numeric" placeholder="Ex: 123456" maxLength={6} value={orderId} onChange={event => onOrderId(event.target.value.replace(/\D/g, '').slice(0, 6))} className={`${field} text-base font-black tracking-wider ${orderId.length === 4 || orderId.length === 6 ? 'border-emerald-500/60' : 'border-zinc-700'}`} required />
      </label>
      <OrderIdentifierSheet platform="99Food" fields={[{ key: 'number', label: 'Número do pedido', length: 6, max: 6, value: orderId }]} onConfirm={values => onOrderId(values.number ?? '')} />
      {children}
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/15 bg-zinc-950/40 p-3 text-[10px] leading-relaxed text-zinc-400"><ShoppingBag size={15} className="mt-0.5 shrink-0 text-amber-300" /><span>Venda e cliente entram nos relatórios. {dflLogistics ? 'A logística e a produtividade ficam com a DFL.' : 'A logística é da 99Food, sem rota ou acerto DFL.'}</span></div>
    </section>
  );
  return null;
}
