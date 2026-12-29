'use client';

import { useEntityFormSession } from '@/components/navigation/useEntityFormSession';
import { Suspense, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ReceiptText, Save } from 'lucide-react';
import { toast } from '@/lib/operational-toast';

import { useAppStore } from '@/store/useAppStore';
import { ExpenseForm, expenseDraftError, parseExpenseAmount, type ExpenseDraft } from '@/components/expenses/ExpenseForm';
import type { OperationalExpense, OperationalExpenseType } from '@/types';
import { isSuperadminUid } from '@/lib/access/roles';

function toLocalInput(value: string) {
  const d = new Date(value);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function Content() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get('id');

  const expense = useAppStore((state) =>
    state.operationalExpenses.find((item) => item.id === id),
  );
  const motoboys = useAppStore((state) => state.motoboys);
  const update = useAppStore((state) => state.updateOperationalExpense);

  if (!expense) return <div className="dfl-page"><p className="py-20 text-center text-sm font-bold text-zinc-500">Despesa não encontrada.</p></div>;
  if (expense.source_id?.startsWith('purchase-freight:')) return <LinkedUberExpenseEditor key={expense.id} expense={expense}/>;
  return <ManualExpenseEditor key={expense.id} expense={expense}/>;
}

function ManualExpenseEditor({expense}:{expense:OperationalExpense}) {
  const router=useRouter();
  const motoboys=useAppStore(state=>state.motoboys);
  const update=useAppStore(state=>state.updateOperationalExpense);
  const [draft,setDraft]=useState<ExpenseDraft>(()=>({type:expense.type||'outro',description:expense.description||'',amount:expense.amount.toFixed(2).replace('.',','),occurredAt:toLocalInput(expense.occurred_at),motoboyId:expense.motoboy_id||'',observation:expense.observation||''}));
  const set=(patch:Partial<ExpenseDraft>)=>setDraft(current=>({...current,...patch}));
  const [saving, setSaving] = useState(false);
  const session=useEntityFormSession({fallback:'/despesas',busy:saving,label:'Despesa não salva',record:expense,values:[draft.type,draft.description,draft.amount,draft.occurredAt,draft.motoboyId,draft.observation]});

  if (!expense) {
    return (
      <div className="dfl-page">
        <p className="py-20 text-center text-sm font-bold text-zinc-500">
          Despesa não encontrada.
        </p>
      </div>
    );
  }

  if (expense.source_id?.startsWith('purchase-freight:')) {
    return <LinkedUberExpenseEditor key={expense.id} expense={expense}/>;
  }

  if (expense.source_kind === 'motoboy_settlement') {
    return (
      <div className="dfl-page">
        <button
          type="button"
          onClick={() => router.replace('/despesas')}
          className="dfl-icon-button"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="dfl-empty">
          <ReceiptText size={30} className="mx-auto text-zinc-700" />
          <p className="mt-3 text-sm font-black text-zinc-300">
            Acerto protegido
          </p>
          <p className="mx-auto mt-1 max-w-[260px] text-[11px] text-zinc-600">
            Despesas geradas pelo acerto do motoboy preservam o vínculo histórico.
            Faça a correção no fluxo de acerto quando necessário.
          </p>
        </div>
      </div>
    );
  }

  const save = async () => {
    const problem = expenseDraftError(draft);
    if (problem) { toast.error(problem); return; }
    const selectedMotoboy = motoboys.find((item) => item.id === draft.motoboyId);

    if(!session.tryBegin())return;
    setSaving(true);
    try {
      await update(expense.id, {
        type: draft.type,
        description: draft.description.trim(),
        amount: parseExpenseAmount(draft.amount),
        occurred_at: new Date(draft.occurredAt).toISOString(),
        motoboy_id: selectedMotoboy?.id,
        motoboy_name: selectedMotoboy?.name,
        observation: draft.observation.trim() || undefined,
      },expense.updated_at??null);

      toast.success('Despesa atualizada.');
      router.replace('/despesas');
    } catch (error) {
      toast.error('Não foi possível atualizar.', {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      session.end();
      setSaving(false);
    }
  };

  return (
    <div className="dfl-page" data-dfl-unsaved-form={session.guard.dirty?'true':undefined}>{session.guard.dialog}
      {session.conflict&&<p role="alert" className="rounded-xl border border-amber-500/30 p-3 text-xs text-amber-300">Despesa alterada em outro fluxo. Reabra a ficha antes de salvar.</p>}
      <ExpenseForm context="edit" draft={draft} set={set} motoboys={motoboys} saving={saving} onBack={()=>session.guard.requestLeave()} onSubmit={()=>void save()}/>
    </div>
  );
}

function LinkedUberExpenseEditor({expense}:{expense:OperationalExpense}){
  const router=useRouter();
  const purchaseId=expense.source_id!.slice('purchase-freight:'.length);
  const supply=useAppStore(state=>state.stockSupplies.find(item=>item.id===purchaseId));
  const user=useAppStore(state=>state.user);
  const correct=useAppStore(state=>state.correctLinkedUberExpense);
  const expected=useRef(expense.updated_at);
  const lock=useRef(false);
  const [amount,setAmount]=useState(expense.amount.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false}));
  const [reason,setReason]=useState('');
  const [saving,setSaving]=useState(false);
  const currency=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const numeric=Number(amount.replace(/\./g,'').replace(',','.'));
  const stale=expected.current!==expense.updated_at;
  const eligible=Boolean(user&&isSuperadminUid(user.uid)&&supply?.freight_kind==='uber'&&supply.freight_posted_at&&supply.freight_posting_id===expense.id);
  const submit=async()=>{
    if(lock.current||!eligible||stale)return;
    if(!Number.isFinite(numeric)||numeric<=0||Math.abs(numeric-Math.round(numeric*100)/100)>1e-8||reason.trim().length<3){toast.error('Informe o valor e o motivo da correção.');return;}
    lock.current=true;setSaving(true);
    try{await correct(expense.id,{expectedUpdatedAt:expected.current,amount:numeric,reason});toast.success('Frete corrigido na compra e na despesa.');router.replace('/despesas');}
    catch(error){toast.error('Não foi possível corrigir o frete.',{description:error instanceof Error?error.message:undefined});}
    finally{lock.current=false;setSaving(false);}
  };
  return <div className="dfl-page">
    <header className="flex items-center gap-3"><button type="button" onClick={()=>router.replace('/despesas')} className="dfl-icon-button" aria-label="Voltar"><ChevronLeft size={20}/></button><div><p className="text-[11px] font-black text-violet-400">Ajuste auditável</p><h1 className="font-heading text-xl font-black text-zinc-100">Frete vinculado à compra</h1></div></header>
    <section className="rounded-[24px] border border-violet-500/25 bg-zinc-900/55 p-4">
      <p className="text-sm font-bold text-zinc-200">{expense.description}</p><p className="mt-1 text-2xl font-black text-zinc-100">{currency(expense.amount)}</p><p className="mt-2 text-xs leading-relaxed text-zinc-400">O valor da corrida e o total da compra são corrigidos juntos. Itens, estoque, data e identidade do lançamento permanecem intactos.</p>
      <button type="button" onClick={()=>router.push(`/abastecimentos/detalhes?id=${encodeURIComponent(purchaseId)}`)} className="mt-3 min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-black text-sky-300">Abrir compra de origem</button>
    </section>
    {stale&&<p role="alert" className="rounded-xl border border-amber-500/30 p-3 text-xs text-amber-300">O lançamento mudou em outro aparelho. Volte à lista e reabra para corrigir a versão atual.</p>}
    {!eligible?<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Correção indisponível: confirme o vínculo da compra e as permissões do proprietário.</p>:<section className="space-y-4 rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-4">
      <Field label="Novo valor da corrida"><input aria-label="Novo valor da corrida" value={amount} inputMode="decimal" onChange={e=>setAmount(e.target.value.replace(/[^\d.,]/g,''))} className="dfl-search px-3.5"/></Field>
      <Field label="Motivo da correção"><textarea aria-label="Motivo da correção" value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} rows={3} placeholder="Ex.: valor final do recibo do Uber" className="w-full resize-none rounded-[16px] border border-zinc-800 bg-zinc-950/55 p-3 text-sm text-zinc-100 outline-none focus:border-violet-500/50"/></Field>
      {supply&&Number.isFinite(numeric)&&numeric>0&&<div className="rounded-xl bg-zinc-950/70 p-3 text-xs text-zinc-300">Total da compra após correção: <b>{currency(supply.total_amount-expense.amount+numeric)}</b></div>}
      <button type="button" onClick={()=>void submit()} disabled={saving||stale||!Number.isFinite(numeric)||numeric<=0||Math.round(numeric*100)===Math.round(expense.amount*100)||reason.trim().length<3} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40"><Save size={17}/>{saving?'Corrigindo…':'Salvar correção'}</button>
    </section>}
    {!!expense.freight_corrections?.length&&<details className="rounded-2xl border border-zinc-800 p-3"><summary className="cursor-pointer text-xs font-black text-zinc-300">Histórico de correções · {expense.freight_corrections.length}</summary><div className="mt-3 space-y-2">{[...expense.freight_corrections].reverse().map((item,i)=><article key={item.at+'-'+i} className="rounded-xl bg-zinc-900/60 p-3 text-xs text-zinc-400"><p className="font-bold text-zinc-200">{currency(item.previous_amount)} → {currency(item.next_amount)}</p><p className="mt-1 break-words">{item.reason}</p><p className="mt-1 text-[11px]">{new Date(item.at).toLocaleString('pt-BR')} · {item.actor_name||'Proprietário'}</p></article>)}</div></details>}
  </div>;
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-black text-zinc-600">
        {label}
      </span>
      {children}
    </label>
  );
}

export default function EditExpensePage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-zinc-600">Carregando...</div>
      }
    >
      <Content />
    </Suspense>
  );
}
