import { componentLabel, compositionLine, distributionLabels, extraLabel, type CompositionLine } from '@/lib/operation/order-composition';
import { ChevronRight, CirclePlus, Globe2 } from 'lucide-react';
import type { Delivery } from '@/types';

/** Na tela a multiplicação usa ×, como no título do item. */
const times = (label: string) => label.replace(/^(\d+)x /, '$1× ');

/** O que muda no preparo, sempre junto do produto a que pertence: total pedido e quanto vai em cada unidade.
 * `selectedAddons` vale para cada unidade da linha; a divisão por lanche só aparece quando o Site a informou. */
export function PersonalizationNote({ line, title }: { line: CompositionLine; title?: string }) {
  const distribution = line.distribution ? distributionLabels(line.distribution) : [];
  if (!line.extras.length && !line.observation && !distribution.length) return null;
  return <div data-personalization className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-amber-200">
    <p className="flex items-center gap-1.5 text-[11px] font-medium"><CirclePlus size={13} aria-hidden="true" />{title ?? (line.extras.length || distribution.length ? 'Personalização' : 'Observação')}</p>
    {line.extras.map((extra, i) => <p key={i} className="mt-0.5 flex items-baseline justify-between gap-3">
      <span className="min-w-0 break-words text-sm font-semibold">+ {times(extraLabel({ ...extra, quantity: extra.quantity * line.quantity }))}</span>
      {line.quantity > 1 && <span className="shrink-0 text-xs text-amber-300">{extra.quantity} por unidade</span>}
    </p>)}
    {distribution.length > 0 && <ul data-distribution className="mt-1 space-y-0.5 border-t border-amber-500/20 pt-1 text-xs">
      {line.quantity > 1 && <li className="text-amber-300">Vale para cada uma das {line.quantity} unidades</li>}
      {distribution.map(label => <li key={label} className="break-words">{label.replace(/(\d+)x /g, '$1× ')}</li>)}
    </ul>}
    {line.observation && <p className="mt-0.5 break-words text-xs font-medium">{line.extras.length ? 'Obs.: ' : ''}{line.observation}</p>}
  </div>;
}

function money(value: number) { return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }

export function SiteOrderSnapshot({ delivery, privacy = false, showNote = true }: { delivery: Delivery; privacy?: boolean; showNote?: boolean }) {
  const snapshot = delivery.site_order_commercial;
  if (delivery.source_system !== 'dfl_site' || !snapshot) return null;
  const itemCount = (snapshot.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
  return (
    <section aria-label="Pedido do Site" data-site-composition>
      <div className="flex items-center gap-2">
        <Globe2 size={15} aria-hidden="true" className="shrink-0 text-emerald-400" />
        <p className="min-w-0 flex-1 text-xs font-medium text-zinc-400">Pedido do Site · {itemCount} {itemCount === 1 ? 'item' : 'itens'}</p>
      </div>
      {snapshot.items?.length ? <ul className="mt-1 divide-y divide-zinc-800/70">{snapshot.items.map((item, index) => {
        const line = compositionLine(item);
        return (
          <li key={`${item.id || item.name}-${index}`} className="py-2.5">
            <div className="flex items-start justify-between gap-3"><b className="min-w-0 break-words text-sm font-semibold leading-snug text-zinc-100">{line.quantity}× {line.name}</b>{!privacy && <span className="shrink-0 text-xs text-zinc-400">{money(line.lineTotal)}</span>}</div>
            {line.components.length > 0 && <ul className="mt-1 space-y-0.5 text-xs text-zinc-300">{line.components.map((part, i) => <li key={i} className={'break-words ' + (part.drink ? 'text-sky-300' : '')}>{times(componentLabel(part))}</li>)}</ul>}
            <PersonalizationNote line={line} />
            {line.incomplete && <p className="mt-1 text-xs text-amber-300">Composição incompleta no registro — conferir cadastro</p>}
            {line.announced.length > 0 && <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-xs text-zinc-500">Como estava no cardápio<ChevronRight size={14} aria-hidden="true" className="group-open:rotate-90" /></summary>
              <ul className="space-y-0.5 pb-1 text-xs text-zinc-500">{line.announced.map(label => <li key={label} className="break-words">{label}</li>)}</ul>
            </details>}
          </li>
        );
      })}</ul> : <p className="mt-2 text-xs text-zinc-500">O Site não enviou itens reconhecíveis neste registro.</p>}
      {showNote && snapshot.order_note && <p className="mt-2 whitespace-pre-wrap break-words text-xs text-amber-300">Pedido: {snapshot.order_note}</p>}
      {!privacy && <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-zinc-800/70 pt-3 text-xs">
        <span className="text-zinc-500">Subtotal</span><b className="text-right text-zinc-300">{money(snapshot.subtotal)}</b>
        {snapshot.delivery_fee > 0 && <><span className="text-zinc-500">Entrega</span><b className="text-right text-zinc-300">{money(snapshot.delivery_fee)}</b></>}
        {snapshot.discount > 0 && <><span className="text-zinc-500">Desconto{snapshot.coupon_code ? ` · ${snapshot.coupon_code}` : ''}</span><b className="text-right text-emerald-400">− {money(snapshot.discount)}</b></>}
        <span className="mt-1 font-black text-zinc-300">Total do Site</span><strong className="mt-1 text-right text-sm font-semibold text-zinc-100">{money(snapshot.total)}</strong>
      </div>}
    </section>
  );
}
