'use client';

import { useState } from 'react';
import { Bike, BriefcaseBusiness, CarFront, ChevronLeft, Ellipsis, Package, ReceiptText, Save, Truck, Utensils, Wrench } from 'lucide-react';
import { QuickDriverSheet } from '@/components/motoboys/QuickDriverSheet';
import { MoneyKeypadSheet } from '@/components/ui/MoneyKeypadSheet';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { PremiumDateTimeField } from '@/components/ui/PremiumTemporalFields';
import type { Motoboy, OperationalExpenseType } from '@/types';

export type ExpenseDraft = { type: OperationalExpenseType; description: string; amount: string; occurredAt: string; motoboyId: string; observation: string };

const OPTIONS:Array<{value:OperationalExpenseType;label:string;description:string;Icon:typeof Bike}>=[
  {value:'motoboy',label:'Motoboy',description:'Diária, complemento, ajuda ou custo ligado ao entregador',Icon:Bike},
  {value:'frete',label:'Frete',description:'Frete avulso ou deslocamento contratado',Icon:Truck},
  {value:'manutencao',label:'Manutenção',description:'Reparo, peça ou manutenção operacional',Icon:Wrench},
  {value:'taxa',label:'Taxa',description:'Taxas, tarifas e cobranças operacionais',Icon:ReceiptText},
  {value:'alimentacao',label:'Alimentação',description:'Refeição ou alimentação ligada à operação',Icon:Utensils},
  {value:'servico',label:'Serviço',description:'Serviço terceirizado ou apoio operacional',Icon:BriefcaseBusiness},
  {value:'material',label:'Material',description:'Material operacional fora do estoque controlado',Icon:Package},
  {value:'outro',label:'Outro',description:'Despesa operacional sem categoria específica',Icon:Ellipsis},
];
export const parseExpenseAmount = (amount: string) => Number(amount.replace(/\./g, '').replace(',', '.'));
/** Mesma regra para criar e editar. */
export function expenseDraftError(draft: ExpenseDraft): string | null {
  const numeric = parseExpenseAmount(draft.amount);
  if (!draft.description.trim()) return 'Informe a descrição da despesa.';
  if (!Number.isFinite(numeric) || numeric <= 0) return 'Informe um valor válido.';
  if (!draft.occurredAt || !Number.isFinite(Date.parse(draft.occurredAt))) return 'Informe data e horário válidos.';
  return null;
}

/** Formulário único de despesa manual: criar e editar compartilham composição e campos. */
export function ExpenseForm({ context, draft, set, motoboys, saving, onBack, onSubmit }: {
  context: 'create' | 'edit'; draft: ExpenseDraft; set: (patch: Partial<ExpenseDraft>) => void;
  motoboys: Motoboy[]; saving: boolean; onBack: () => void; onSubmit: () => void;
}) {
  const [quickDriver, setQuickDriver] = useState(false);
  const creating = context === 'create';
  const needsMotoboy = draft.type === 'motoboy' || draft.type === 'frete';
  // Inativo só aparece quando já é o vínculo registrado.
  const options = motoboys.filter((m) => m.active || m.id === draft.motoboyId).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return <>
    {quickDriver && <QuickDriverSheet onClose={() => setQuickDriver(false)} onCreated={(created) => { set({ motoboyId: created.id }); setQuickDriver(false); }} />}
    <header className="flex items-center gap-3"><button type="button" aria-label="Voltar" onClick={onBack} className="dfl-icon-button"><ChevronLeft size={20}/></button><div><p className="text-[11px] font-black text-rose-400">{creating ? 'Novo lançamento' : 'Ajustar lançamento'}</p><h1 className="font-heading text-xl font-black text-zinc-100">{creating ? 'Nova despesa' : 'Editar despesa'}</h1></div></header>

    {creating && <button type="button" disabled={saving} onClick={() => set({ type: 'frete', motoboyId: '', description: draft.description.trim() ? draft.description : 'Uber · ' })} className="flex min-h-14 items-center gap-3 rounded-2xl border border-violet-500/25 bg-violet-500/[.07] p-3 text-left disabled:opacity-50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/10 text-violet-300"><CarFront size={20}/></span><span><b className="block text-sm text-zinc-100">Uber / corrida avulsa</b><small className="text-[11px] text-zinc-400">Somente se não estiver lançada em uma compra.</small></span></button>}
    <section className="space-y-3"><div><p className="text-[11px] font-black text-zinc-600">Categoria</p><h2 className="mt-0.5 text-sm font-black text-zinc-200">O que gerou este custo?</h2></div><div className="grid grid-cols-2 gap-2">{OPTIONS.map(({value,label,description:help,Icon})=>{const active=draft.type===value;return <button key={value} onClick={()=>{set({type:value,...(value!=='motoboy'&&value!=='frete'?{motoboyId:''}:{})})}} className={`min-h-[104px] rounded-[20px] border p-3 text-left transition active:scale-[.98] ${active?'border-rose-400/35 bg-rose-500/[.08]':'border-zinc-800 bg-zinc-900/40'}`}><span className={`grid h-9 w-9 place-items-center rounded-xl ${active?'bg-rose-500/15 text-rose-300':'bg-zinc-950/60 text-zinc-500'}`}><Icon size={17}/></span><p className="mt-2 text-xs font-black text-zinc-200">{label}</p><p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-600">{help}</p></button>})}</div></section>

    <section className="space-y-4">
      <Field label="Descrição*"><input value={draft.description} onChange={e=>set({description:e.target.value})} placeholder="Ex.: diária do João, troca de óleo, taxa..." className="h-14 w-full rounded-full border border-zinc-700 bg-transparent px-5 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-sky-400"/></Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Field label="Valor*"><input value={draft.amount} onChange={e=>set({amount:e.target.value.replace(/[^\d.,]/g,'')})} inputMode="decimal" placeholder="0,00" aria-label="Valor" className="h-14 w-full rounded-full border border-zinc-700 bg-transparent px-5 text-xl font-bold tabular-nums text-zinc-50 outline-none focus:border-sky-400"/><MoneyKeypadSheet label="Valor da despesa" value={draft.amount} onConfirm={amount=>set({amount})}/></Field><div className="min-w-0"><PremiumDateTimeField label="Quando" value={draft.occurredAt} onChange={occurredAt=>set({occurredAt})} required /></div></div>
      {needsMotoboy&&<Field label="Motoboy relacionado · opcional"><PremiumChoicePicker icon={Bike} iconClass="text-emerald-300" confirm create={{label:'Cadastrar motoboy',onCreate:()=>setQuickDriver(true)}} label="Motoboy relacionado" value={draft.motoboyId} onChange={motoboyId=>set({motoboyId})} options={[{value:'',label:'Sem vínculo'},...options.map(m=>({value:m.id,label:`${m.name}${m.active?'':' · inativo (histórico)'}`}))]} /></Field>}
      <Field label="Observação · opcional"><textarea value={draft.observation} onChange={e=>set({observation:e.target.value})} rows={3} placeholder="Detalhe útil para lembrar depois" className="w-full resize-none rounded-[16px] border border-zinc-800/80 bg-zinc-950/55 px-3.5 py-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-700 focus:border-rose-500/50"/></Field>
    </section>

    <div className="rounded-[20px] border border-zinc-800/70 bg-zinc-900/25 p-3"><p className="text-[11px] leading-relaxed text-zinc-600">Compras de estoque e abastecimentos continuam nos módulos próprios. Aqui entram outras despesas da operação para evitar dupla contagem.</p></div>
    <button type="button" disabled={saving} onClick={onSubmit} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-400 text-sm font-black text-zinc-950 active:scale-[.98] disabled:opacity-50"><Save size={17}/>{saving ? 'Salvando...' : creating ? 'Salvar despesa' : 'Salvar alterações'}</button>
  </>;
}

function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block"><span className="mb-1.5 block text-xs font-bold text-zinc-300">{label}</span>{children}</label>}
