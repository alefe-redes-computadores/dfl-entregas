'use client';
import type { AddressScope } from '@/lib/operation/address-correction';

const OPTIONS: [AddressScope, string, string][] = [
  ['order', 'Somente neste pedido', 'Preserva os endereços do cliente.'],
  ['customer', 'Pedido e cadastro do cliente', 'Corrige também o endereço conhecido.'],
  ['new', 'Salvar como outro endereço', 'Mesmo cliente, com mais um destino.'],
];

/** Desenho 09: a correção de um pedido nunca cria outro cliente. */
export function AddressScopeChoice({ customerName, value, onChange, dropsSavedLink }: { dropsSavedLink?: boolean; customerName: string; value: AddressScope; onChange: (scope: AddressScope) => void }) {
  return <fieldset data-address-scope="true" className="space-y-2">
    <legend className="mb-1 text-sm font-bold text-zinc-100">Onde aplicar esta correção?</legend>
    <p className="text-xs text-zinc-500">Cadastro de {customerName} preservado.</p>
    {OPTIONS.map(([scope, title, hint]) => <label key={scope} className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border p-3 ${value === scope ? 'border-emerald-500/50 bg-emerald-500/[.07]' : 'border-zinc-800'}`}>
      <input type="radio" name="address-scope" value={scope} checked={value === scope} onChange={() => onChange(scope)} className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400" />
      <span className="min-w-0"><span className="block text-sm font-bold text-zinc-100">{title}</span><span className="mt-0.5 block text-xs text-zinc-500">{hint}</span></span>
    </label>)}
    {value === 'customer' && dropsSavedLink && <p role="status" className="text-xs text-amber-300">O link salvo no cadastro para o texto antigo deixa de valer. Para manter um destino confirmado, informe o link neste pedido.</p>}
  </fieldset>;
}
