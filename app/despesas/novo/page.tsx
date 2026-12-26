'use client';

import { useEntityFormSession } from '@/components/navigation/useEntityFormSession';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { ExpenseForm, expenseDraftError, parseExpenseAmount, type ExpenseDraft } from '@/components/expenses/ExpenseForm';

const localDateTime=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};

export default function NewExpensePage(){
  const router=useRouter();
  const add=useAppStore(s=>s.addOperationalExpense);
  const motoboys=useAppStore(s=>s.motoboys);
  const [draft,setDraft]=useState<ExpenseDraft>(()=>({type:'motoboy',description:'',amount:'',occurredAt:localDateTime(),motoboyId:'',observation:''}));
  const set=(patch:Partial<ExpenseDraft>)=>setDraft(current=>({...current,...patch}));
  const [saving,setSaving]=useState(false);
  const saveInFlight=useRef(false);
  const session=useEntityFormSession({fallback:'/despesas',busy:saving,label:'Despesa não salva',record:null,values:[draft.type,draft.description,draft.amount,draft.occurredAt,draft.motoboyId,draft.observation]});

  const save=async()=>{if(saveInFlight.current)return;const problem=expenseDraftError(draft);if(problem)return void toast.error(problem);const m=motoboys.find(x=>x.id===draft.motoboyId);const now=new Date().toISOString();saveInFlight.current=true;setSaving(true);let committed=false;try{await add({id:`expense-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,occurred_at:new Date(draft.occurredAt).toISOString(),type:draft.type,description:draft.description.trim(),amount:parseExpenseAmount(draft.amount),motoboy_id:m?.id,motoboy_name:m?.name,source_kind:'manual',observation:draft.observation.trim()||undefined,created_at:now,updated_at:now});committed=true;toast.success('Despesa registrada.');router.replace('/despesas')}catch(error){toast.error('Não foi possível salvar a despesa.',{description:error instanceof Error?error.message:undefined})}finally{if(!committed){saveInFlight.current=false;setSaving(false)}}};

  return <div className="dfl-page" data-dfl-unsaved-form={session.guard.dirty?'true':undefined}>{session.guard.dialog}
    <ExpenseForm context="create" draft={draft} set={set} motoboys={motoboys} saving={saving} onBack={()=>session.guard.requestLeave()} onSubmit={()=>void save()}/>
  </div>
}
