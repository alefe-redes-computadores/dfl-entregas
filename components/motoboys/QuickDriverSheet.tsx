'use client';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { FieldRequirement } from '@/components/ui/FieldRequirement';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';
import { useAppStore } from '@/store/useAppStore';
import type { Motoboy } from '@/types';

/** Cadastro rápido único de motoboy, usado em Nova rota e Editar rota. A ficha completa fica em Motoboys. */
export function QuickDriverSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (motoboy: Motoboy) => void }) {
  const motoboys = useAppStore(state => state.motoboys);
  const addMotoboy = useAppStore(state => state.addMotoboy);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  useOperationalDialog(panel, () => { if (!lock.current) onClose(); }, { enabled: true, priority: 400 });
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    // O formulário fica dentro de outro fluxo: o envio não pode subir para ele.
    event.stopPropagation();
    const trimmed = name.trim();
    if (!trimmed || lock.current) return;
    if (motoboys.some(m => m.name.trim().toLocaleLowerCase('pt-BR') === trimmed.toLocaleLowerCase('pt-BR'))) { toast.error('Esse motoboy já está cadastrado.'); return; }
    lock.current = true; setBusy(true);
    try {
      const motoboy: Motoboy = { id: Date.now().toString(), name: trimmed, active: true, createdAt: new Date().toISOString() };
      await addMotoboy(motoboy);
      toast.success('Motoboy cadastrado.');
      toast.warning(`${trimmed} não tem regra de pagamento. Configure em Motoboys antes do primeiro acerto.`);
      onCreated(motoboy);
    } catch { toast.error('Não foi possível cadastrar o motoboy.'); } finally { lock.current = false; setBusy(false); }
  };
  return <div onClick={() => { if (!busy) onClose(); }} className="fixed inset-0 z-[180] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
    <div ref={panel} role="dialog" aria-modal="true" aria-label="Cadastrar motoboy" onClick={event => event.stopPropagation()} className="safe-bottom w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-5">
      <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-zinc-100">Cadastrar motoboy</h2><button type="button" aria-label="Fechar" disabled={busy} onClick={onClose} className="grid h-11 w-11 place-items-center rounded-xl bg-zinc-900 text-zinc-400"><X size={18}/></button></div>
      <form onSubmit={save} className="mt-4 space-y-3">
        <label className="block text-xs font-medium text-zinc-300">Nome*<input autoFocus required aria-describedby="quick-driver-required" value={name} onChange={event => setName(event.target.value)} placeholder="Ex.: João Vitor" className="mt-2 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100"/></label>
        <FieldRequirement id="quick-driver-required" length={name.trim().length} min={1} label="Informe o nome do motoboy para salvar."/>
        <button type="submit" disabled={busy || !name.trim()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-bold text-zinc-950 disabled:opacity-50">{busy ? 'Salvando…' : 'Salvar motoboy'}</button>
      </form>
    </div>
  </div>;
}
