// components/motoboys/MotoboyForm.tsx
'use client';
import { useEntityFormSession } from '@/components/navigation/useEntityFormSession';
import { ProfileAvatarPicker } from '@/components/customers/ProfileAvatar';

import { useState } from 'react';
import { Bike, Calculator, Check, Package, UserRound } from 'lucide-react';
import type { Motoboy, MotoboyPaymentRule, MotoboyType, PaymentRuleType } from '@/types';

export interface MotoboyFormValue { name:string; active:boolean; type:MotoboyType; avatar:string; payment_rule?:MotoboyPaymentRule; ifood_confirmation_mode?: 'store' | 'motoboy'; message_detail_mode?: 'compact' | 'guided'; internal_owner_verified?: boolean; settlement_required?: boolean; }
interface Props { initial?:Motoboy; busy?:boolean; submitLabel:string; onSubmit:(value:MotoboyFormValue)=>Promise<void>; }
const moneyInput=(value:string)=>{const digits=value.replace(/\D/g,'');return digits?(Number(digits)/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'';};
const moneyNumber=(value:string)=>Number(value.replace(/\./g,'').replace(',','.'))||0;

export function MotoboyForm({initial,busy,submitLabel,onSubmit}:Props){
  const [internalOwner,setInternalOwner]=useState(initial?.internal_owner_verified===true);
  const [settlementRequired,setSettlementRequired]=useState(initial?.settlement_required!==false);
  const [ifoodMode,setIfoodMode]=useState<'store' | 'motoboy'>(initial?.ifood_confirmation_mode || 'store');
  const [messageDetailMode,setMessageDetailMode]=useState<'compact' | 'guided'>(initial?.message_detail_mode === 'guided' ? 'guided' : 'compact');
  const [name,setName]=useState(initial?.name||'');const [type,setType]=useState<MotoboyType>(initial?.type||'fixo');const [active,setActive]=useState(initial?.active??true);const [avatar,setAvatar]=useState(initial?.avatar||'bike-sky');
  const [ruleType,setRuleType]=useState<PaymentRuleType|''>(initial?.payment_rule?.type||'');const [fixed,setFixed]=useState(initial?.payment_rule?.fixed_amount?initial.payment_rule.fixed_amount.toLocaleString('pt-BR',{minimumFractionDigits:2}):'');const [rate,setRate]=useState(initial?.payment_rule?.delivery_fee?initial.payment_rule.delivery_fee.toLocaleString('pt-BR',{minimumFractionDigits:2}):'');const [threshold,setThreshold]=useState(initial?.payment_rule?.threshold?.toString()||'');const [extra,setExtra]=useState(initial?.payment_rule?.extra_fee?initial.payment_rule.extra_fee.toLocaleString('pt-BR',{minimumFractionDigits:2}):'');const [redeliveryFee,setRedeliveryFee]=useState(initial?.payment_rule?.redelivery_fee?initial.payment_rule.redelivery_fee.toLocaleString('pt-BR',{minimumFractionDigits:2}):'');
  const session=useEntityFormSession({fallback:initial?`/motoboys/details?id=${encodeURIComponent(initial.id)}`:'/motoboys',busy,label:'Cadastro de entregador não salvo',record:initial,values:[internalOwner,settlementRequired,ifoodMode,messageDetailMode,name,type,active,avatar,ruleType,fixed,rate,threshold,extra,redeliveryFee]});
  const buildRule = (): MotoboyPaymentRule | undefined => {
    if (!ruleType) return undefined;
    const redelivery = redeliveryFee.trim() ? {redelivery_fee:moneyNumber(redeliveryFee)} : {};

    if (ruleType === 'fixed') {
      return {
        type: 'fixed',
        fixed_amount: moneyNumber(fixed),
        ...redelivery,
      };
    }

    if (ruleType === 'per_delivery') {
      return {
        type: 'per_delivery',
        delivery_fee: moneyNumber(rate),
        ...redelivery,
      };
    }

    return {
      type: 'fixed_plus_variable',
      fixed_amount: moneyNumber(fixed),
      threshold: Number(threshold) || 0,
      extra_fee: moneyNumber(extra),
      ...redelivery,
    };
  };
  // Regra escolhida sem valor vira R$ 0,00 em todo o app; quem não recebe por regra usa "Configurar depois" ou dispensa o acerto.
  const ruleWithoutValue = (ruleType === 'fixed' && !moneyNumber(fixed)) || (ruleType === 'per_delivery' && !moneyNumber(rate))
    || (ruleType === 'fixed_plus_variable' && !moneyNumber(fixed) && !moneyNumber(extra));
  return <form data-dfl-unsaved-form={session.guard.dirty?'true':undefined} onSubmit={async event=>{event.preventDefault();if(ruleWithoutValue||!session.tryBegin())return;try{await onSubmit({name:name.trim(),active,type,avatar,payment_rule:buildRule(),ifood_confirmation_mode:ifoodMode,message_detail_mode:messageDetailMode,internal_owner_verified:internalOwner,settlement_required:settlementRequired});}finally{session.end();}}} className="flex flex-col gap-5 pb-10">{session.guard.dialog}{session.conflict&&<p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">Cadastro alterado durante a edição. Seus dados digitados estão preservados; reabra a ficha antes de salvar.</p>}
    <label className="flex flex-col gap-2"><span className="flex items-center gap-2 text-xs font-bold text-zinc-400"><UserRound size={14}/>Nome do entregador</span><input value={name} onChange={event=>setName(event.target.value)} placeholder="Ex: Bruno" required className="field"/></label>
    <ProfileAvatarPicker value={avatar} onChange={setAvatar} fallbackIcon="bike" fallbackTone="sky"/>
    <div className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-1"><button type="button" onClick={()=>setType('fixo')} className={`h-12 rounded-xl text-sm font-bold ${type==='fixo'?'bg-sky-500 text-zinc-950':'text-zinc-500'}`}>Fixo</button><button type="button" onClick={()=>setType('avulso')} className={`h-12 rounded-xl text-sm font-bold ${type==='avulso'?'bg-amber-500 text-zinc-950':'text-zinc-500'}`}>Avulso</button></div>
    <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/35 p-4"><div className="mb-3 flex items-center gap-2"><Calculator size={16} className="text-emerald-400"/><div><p className="text-xs font-black uppercase text-zinc-300">Regra de pagamento</p><p className="text-[10px] text-zinc-500">Nenhum valor é preenchido automaticamente</p></div></div><div className="flex flex-col gap-2">{([['','Configurar depois'],['fixed','Diária fixa'],['per_delivery','Por entrega'],['fixed_plus_variable','Fixo + entregas extras']] as const).map(([value,label])=><button key={value||'none'} type="button" onClick={()=>setRuleType(value)} className={`flex h-11 items-center justify-between rounded-xl px-3 text-left text-xs font-bold ${ruleType===value?'bg-zinc-800 text-zinc-100':'text-zinc-500'}`}>{label}{ruleType===value&&<Check size={15} className="text-emerald-400"/>}</button>)}</div>
      {ruleType==='fixed'&&<div className="mt-4"><MoneyField label="Valor da diária" value={fixed} setValue={setFixed}/></div>} {ruleType==='per_delivery'&&<div className="mt-4"><MoneyField label="Valor por entrega" value={rate} setValue={setRate}/></div>} {ruleType==='fixed_plus_variable'&&<div className="mt-4 grid grid-cols-2 gap-3"><MoneyField label="Base fixa" value={fixed} setValue={setFixed}/><label className="block text-[10px] font-bold text-zinc-500">Entregas inclusas<input type="number" min="0" value={threshold} onChange={event=>setThreshold(event.target.value)} className="field mt-1"/></label><div className="col-span-2 mt-1"><MoneyField label="Valor por entrega extra" value={extra} setValue={setExtra}/></div></div>}
      {ruleType&&<div className="mt-4 rounded-2xl border border-amber-500/20 bg-amber-500/[.04] p-3"><MoneyField label="Retorno físico confirmado (opcional)" value={redeliveryFee} setValue={setRedeliveryFee}/><p className="mt-2 text-[11px] leading-relaxed text-amber-200/80">Apenas configura o valor. Tentativas de entrega não geram pagamento; nenhum retorno entra automaticamente no acerto.</p></div>}
    </section>
    <section className="rounded-[24px] border border-zinc-800 bg-zinc-900/40 p-3.5">
      <p className="text-xs font-black text-zinc-100">Confirmação de entregas iFood</p>
      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">Defina quem confirma os pedidos no portal do iFood, sem confundir código coletado com confirmação externa.</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button type="button" aria-pressed={ifoodMode==='store'} onClick={()=>setIfoodMode('store')} className={`min-h-14 rounded-xl border p-3 text-left text-xs font-bold ${ifoodMode==='store'?'border-emerald-400/45 bg-emerald-500/10 text-emerald-200':'border-zinc-800 text-zinc-400'}`}>Loja recebe os códigos<span className="mt-1 block text-[10px] font-normal">Capturar código, fila externa e alertas</span></button>
        <button type="button" aria-pressed={ifoodMode==='motoboy'} onClick={()=>setIfoodMode('motoboy')} className={`min-h-14 rounded-xl border p-3 text-left text-xs font-bold ${ifoodMode==='motoboy'?'border-amber-400/45 bg-amber-500/10 text-amber-200':'border-zinc-800 text-zinc-400'}`}>Motoboy confirma<span className="mt-1 block text-[10px] font-normal">Sem código e sem alerta para a loja</span></button>
      </div>
    </section>
    <section className="rounded-[24px] border border-emerald-500/20 bg-emerald-500/[.035] p-3.5">
      <p className="text-xs font-black text-zinc-100">Mensagem do motoboy · WhatsApp</p>
      <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">A forma de leitura nao altera cobrancas, codigos ou responsabilidade no portal iFood.</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button type="button" aria-pressed={messageDetailMode==='compact'} onClick={()=>setMessageDetailMode('compact')} className={`rounded-xl border p-3 text-left text-xs font-black ${messageDetailMode==='compact'?'border-emerald-400/40 bg-emerald-500/10 text-emerald-200':'border-zinc-800 text-zinc-400'}`}>Compacta · experiente<span className="mt-1 block text-[10px] font-normal">Checklist só com ações pendentes, sem repetir a rota.</span></button>
        <button type="button" aria-pressed={messageDetailMode==='guided'} onClick={()=>setMessageDetailMode('guided')} className={`rounded-xl border p-3 text-left text-xs font-black ${messageDetailMode==='guided'?'border-amber-400/40 bg-amber-500/10 text-amber-200':'border-zinc-800 text-zinc-400'}`}>Orientada · novo motoboy<span className="mt-1 block text-[10px] font-normal">Passo a passo, codigos, portal e conferencias explicadas.</span></button>
      </div>
    </section>
    <label className="flex items-start gap-3 rounded-xl border border-sky-500/20 bg-sky-500/[.04] p-3 text-xs text-zinc-300"><input type="checkbox" checked={!settlementRequired} onChange={event=>setSettlementRequired(!event.target.checked)} className="mt-0.5 accent-sky-400"/><span><b className="block text-sky-300">Não exigir acerto financeiro</b><span className="mt-1 block text-[11px]">Para entregador que trabalha sem diária. As entregas reais seguem registradas; o app não cria pendência de acerto de R$ 0,00. É independente de perfil interno/teste.</span></span></label>
    <label className="flex items-start gap-3 rounded-xl border border-violet-500/20 bg-violet-500/[.04] p-3 text-xs text-zinc-300"><input type="checkbox" checked={internalOwner} onChange={event=>setInternalOwner(event.target.checked)} className="mt-0.5 accent-violet-500"/><span><b className="block text-violet-300">DEV · Motoboy interno verificado</b><span className="mt-1 block text-[11px]">Marque somente o cadastro operacional usado como apoio/teste. Nome parecido nunca exclui outra pessoa dos rankings.</span></span></label>
    {initial&&<div className={`flex items-center justify-between rounded-2xl border p-4 ${active?'border-emerald-500/20 bg-emerald-500/5':'border-red-500/20 bg-red-500/5'}`}><div><p className="text-sm font-bold text-zinc-200">Entregador ativo</p><p className="text-[10px] text-zinc-500">Inativos não aparecem em novas rotas</p></div><button type="button" onClick={()=>setActive(value=>!value)} className={`relative h-7 w-12 rounded-full ${active?'bg-emerald-500':'bg-zinc-700'}`}><span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${active?'translate-x-5':'translate-x-0'}`}/></button></div>}
    {ruleWithoutValue&&<p role="status" className="text-xs text-amber-200">Informe o valor da regra, ou escolha “Configurar depois”.</p>}
    <button disabled={busy||!name.trim()||ruleWithoutValue} className="h-14 rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60">{busy?'Salvando...':submitLabel}</button>
    <style jsx>{`.field{height:3.25rem;width:100%;border-radius:1rem;border:1px solid rgb(39 39 42);background:rgb(24 24 27/.6);padding:0 1rem;color:rgb(244 244 245);font-size:.875rem;outline:none}.field:focus{border-color:rgb(14 165 233)}`}</style>
  </form>;
}
function MoneyField({
  label,
  value,
  setValue,
}: {
  label: string;
  value: string;
  setValue: (value: string) => void;
}) {
  return (
    <label className="block text-[10px] font-bold text-zinc-500">
      {label}
      <div className="relative mt-1">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-zinc-500">
          R$
        </span>
        <input
          value={value}
          onChange={(event) => setValue(moneyInput(event.target.value))}
          inputMode="numeric"
          placeholder="0,00"
          className="h-[3.25rem] w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 pl-11 pr-4 text-sm font-bold text-zinc-100 outline-none transition focus:border-sky-500"
        />
      </div>
    </label>
  );
}
