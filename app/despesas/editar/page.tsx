'use client';

import { QuickDriverSheet } from '@/components/motoboys/QuickDriverSheet';
import { useEntityFormSession } from '@/components/navigation/useEntityFormSession';
import { Suspense, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bike,
  BriefcaseBusiness,
  ChevronLeft,
  Ellipsis,
  Package,
  ReceiptText,
  Save,
  Truck,
  Utensils,
  Wrench,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';

import { useAppStore } from '@/store/useAppStore';
import type { OperationalExpense, OperationalExpenseType } from '@/types';
import { isSuperadminUid } from '@/lib/access/roles';
import { PremiumChoicePicker } from '@/components/ui/PremiumChoicePicker';
import { PremiumDateTimeField } from '@/components/ui/PremiumTemporalFields';

const OPTIONS: Array<{
  value: OperationalExpenseType;
  label: string;
  Icon: typeof Bike;
}> = [
  { value: 'motoboy', label: 'Motoboy', Icon: Bike },
  { value: 'frete', label: 'Frete', Icon: Truck },
  { value: 'manutencao', label: 'Manutenção', Icon: Wrench },
  { value: 'taxa', label: 'Taxa', Icon: ReceiptText },
  { value: 'alimentacao', label: 'Alimentação', Icon: Utensils },
  { value: 'servico', label: 'Serviço', Icon: BriefcaseBusiness },
  { value: 'material', label: 'Material', Icon: Package },
  { value: 'outro', label: 'Outro', Icon: Ellipsis },
];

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
  const [type, setType] = useState<OperationalExpenseType>(
    expense?.type || 'outro',
  );
  const [description, setDescription] = useState(expense?.description || '');
  const [amount, setAmount] = useState(
    expense ? String(expense.amount).replace('.', ',') : '',
  );
  const [occurredAt, setOccurredAt] = useState(
    expense ? toLocalInput(expense.occurred_at) : '',
  );
  const [motoboyId, setMotoboyId] = useState(expense?.motoboy_id || '');
  const [quickDriver, setQuickDriver] = useState(false);
  const [observation, setObservation] = useState(expense?.observation || '');
  const [saving, setSaving] = useState(false);
  const session=useEntityFormSession({fallback:'/despesas',busy:saving,label:'Despesa não salva',record:expense,values:[type,description,amount,occurredAt,motoboyId,observation]});

  const activeMotoboys = useMemo(
    () =>
      motoboys
        .filter((item) => item.active || item.id === expense?.motoboy_id)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [expense?.motoboy_id, motoboys],
  );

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
    const numeric = Number(amount.replace(/\./g, '').replace(',', '.'));

    if (!description.trim()) {
      toast.error('Informe a descrição.');
      return;
    }

    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast.error('Informe um valor válido.');
      return;
    }

    if (!occurredAt || !Number.isFinite(Date.parse(occurredAt))) { toast.error('Informe data e horário válidos.'); return; }
    const selectedMotoboy = motoboys.find((item) => item.id === motoboyId);

    if(!session.tryBegin())return;
    setSaving(true);
    try {
      await update(expense.id, {
        type,
        description: description.trim(),
        amount: numeric,
        occurred_at: new Date(occurredAt).toISOString(),
        motoboy_id: selectedMotoboy?.id,
        motoboy_name: selectedMotoboy?.name,
        observation: observation.trim() || undefined,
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
    {quickDriver&&<QuickDriverSheet onClose={()=>setQuickDriver(false)} onCreated={created=>{setMotoboyId(created.id);setQuickDriver(false);}}/>}
      {session.conflict&&<p role="alert" className="rounded-xl border border-amber-500/30 p-3 text-xs text-amber-300">Despesa alterada em outro fluxo. Reabra a ficha antes de salvar.</p>}
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => session.guard.requestLeave()}
          className="dfl-icon-button"
        >
          <ChevronLeft size={20} />
        </button>
        <div>
          <p className="text-[10px] font-black text-rose-400">
            Ajustar lançamento
          </p>
          <h1 className="font-heading text-xl font-black text-zinc-100">
            Editar despesa
          </h1>
        </div>
      </header>

      <section className="grid grid-cols-4 gap-2">
        {OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setType(value);
              if (value !== 'motoboy' && value !== 'frete') {
                setMotoboyId('');
              }
            }}
            className={`rounded-[16px] border px-1 py-3 ${
              type === value
                ? 'border-rose-400/35 bg-rose-500/[.08] text-rose-300'
                : 'border-zinc-800 bg-zinc-900/40 text-zinc-600'
            }`}
          >
            <Icon size={15} className="mx-auto" />
            <span className="mt-1.5 block truncate text-[8px] font-black">
              {label}
            </span>
          </button>
        ))}
      </section>

      <section className="space-y-3 rounded-[24px] border border-zinc-800/80 bg-zinc-900/35 p-4">
        <Field label="Descrição">
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="dfl-search px-3.5"
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Valor">
            <input
              value={amount}
              onChange={(event) =>
                setAmount(event.target.value.replace(/[^\d.,]/g, ''))
              }
              inputMode="decimal"
              className="dfl-search px-3.5"
            />
          </Field>

          <div className="min-w-0"><PremiumDateTimeField label="Quando" value={occurredAt} onChange={setOccurredAt} required /></div>
        </div>

        {(type === 'motoboy' || type === 'frete') && (
          <Field label="Motoboy relacionado">
            <PremiumChoicePicker icon={Bike} iconClass="text-emerald-300" confirm create={{label:'Cadastrar motoboy',onCreate:()=>setQuickDriver(true)}} label="Motoboy relacionado" value={motoboyId} onChange={setMotoboyId}
              options={[{value:'',label:'Sem vínculo'},...activeMotoboys.map(motoboy=>({value:motoboy.id,label:`${motoboy.name}${!motoboy.active ? ' · inativo (histórico)' : ''}`}))]} />
          </Field>
        )}

        <Field label="Observação">
          <textarea
            value={observation}
            onChange={(event) => setObservation(event.target.value)}
            rows={3}
            className="w-full resize-none rounded-[16px] border border-zinc-800/80 bg-zinc-950/55 px-3.5 py-3 text-sm text-zinc-100 outline-none focus:border-rose-500/50"
          />
        </Field>
      </section>

      <button
        type="button"
        disabled={saving}
        onClick={save}
        className="flex min-h-[52px] items-center justify-center gap-2 rounded-[16px] bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-50"
      >
        <Save size={17} />
        {saving ? 'Salvando...' : 'Salvar alterações'}
      </button>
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
    <header className="flex items-center gap-3"><button type="button" onClick={()=>router.replace('/despesas')} className="dfl-icon-button" aria-label="Voltar"><ChevronLeft size={20}/></button><div><p className="text-[10px] font-black text-violet-400">Ajuste auditável</p><h1 className="font-heading text-xl font-black text-zinc-100">Frete vinculado à compra</h1></div></header>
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
    {!!expense.freight_corrections?.length&&<details className="rounded-2xl border border-zinc-800 p-3"><summary className="cursor-pointer text-xs font-black text-zinc-300">Histórico de correções · {expense.freight_corrections.length}</summary><div className="mt-3 space-y-2">{[...expense.freight_corrections].reverse().map((item,i)=><article key={item.at+'-'+i} className="rounded-xl bg-zinc-900/60 p-3 text-xs text-zinc-400"><p className="font-bold text-zinc-200">{currency(item.previous_amount)} → {currency(item.next_amount)}</p><p className="mt-1 break-words">{item.reason}</p><p className="mt-1 text-[10px]">{new Date(item.at).toLocaleString('pt-BR')} · {item.actor_name||'Proprietário'}</p></article>)}</div></details>}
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
      <span className="mb-1.5 block text-[9px] font-black text-zinc-600">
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
