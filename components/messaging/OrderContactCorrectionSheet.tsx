'use client';
import {useRef,useState} from 'react';
import {Phone} from 'lucide-react';
import type {Delivery} from '@/types';
import {useAppStore} from '@/store/useAppStore';
import {FilterSheet} from '@/components/ui/FilterSheet';
import {isSuperadminUid} from '@/lib/access/roles';
import {contactE164,contactDigits} from '@/lib/integration/contactCorrectionPolicy';
import {formatBrazilPhone} from '@/lib/phone';
import {getFulfillmentMode} from '@/lib/delivery-mode';
import {manualOrderNoticeEligible} from '@/lib/integration/manualMessagingPolicy';
import {captureEditDraft,editDraftStillCurrent} from '@/lib/operation/edit-draft-revision';
import {isCancelledSiteDelivery} from '@/lib/integration/site-order';
import {contactCustomerSnapshot,maskContact,orderRecipient,planOrderContactCorrection,type ContactScope} from '@/lib/operation/order-contact-scope';
import {kickSiteContactCorrection} from '@/lib/integration/client/r76KitchenKick';
import {toast} from '@/lib/operational-toast';
export function OrderContactCorrectionSheet({delivery,onClose}:{delivery:Delivery;onClose:()=>void}){
 const owner=useAppStore(s=>s.user?.uid),customer=useAppStore(s=>s.customers.find(c=>c.id===delivery.customer_id&&!c.merged_into));
 const baseline=useRef(captureEditDraft(owner,delivery)),customerBaseline=useRef(contactCustomerSnapshot(customer)),original=useRef(delivery),lock=useRef(false);
 const [phone,setPhone]=useState(''),[consent,setConsent]=useState(false),[scope,setScope]=useState<ContactScope>('order'),[ack,setAck]=useState(false),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const site=original.current.source_system==='dfl_site',eligible=site||manualOrderNoticeEligible({phone,origin:original.current.origin,fulfillmentMode:getFulfillmentMode(original.current),allowExternalKitchen:true});
 const valid=Boolean(contactE164(phone)&&contactE164(phone)!==orderRecipient(original.current));
 const current=editDraftStillCurrent(baseline.current,owner,delivery);
 const customerCurrent=contactCustomerSnapshot(customer)===customerBaseline.current;
 const externalUnsupported=!site&&Boolean(original.current.external_order_id);
 const ready=isSuperadminUid(owner)&&current&&!externalUnsupported&&!isCancelledSiteDelivery(delivery)&&valid&&!uncertain&&(!site&&scope==='customer'?Boolean(customer&&customerCurrent&&ack):true);
 const save=async()=>{
  if(!ready||lock.current)return;
  const snapshot=useAppStore.getState(),d=snapshot.deliveries.find(x=>x.id===original.current.id),c=snapshot.customers.find(x=>x.id===d?.customer_id&&!x.merged_into);
  if(!d||!isSuperadminUid(snapshot.user?.uid)||!editDraftStillCurrent(baseline.current,snapshot.user?.uid,d)||scope==='customer'&&contactCustomerSnapshot(c)!==customerBaseline.current){toast.error('Dados alterados. Reabra a correção.');return;}
  lock.current=true;setBusy(true);
  try{
   if(site){
    const response=await kickSiteContactCorrection({deliveryId:d.id,expectedPhone:contactDigits(d.phone),previousRevision:d.site_contact_revision||'',phone,consent});
    if(useAppStore.getState().user?.uid!==owner)return;
    if(!response.ok||!['confirmed','unchanged'].includes(response.status||'')){
     setUncertain(true);toast.warning('Correção não confirmada. Consulte o pedido antes de repetir.');return;
    }
    await useAppStore.getState().initData();
    const state=useAppStore.getState(),mirrored=state.deliveries.find(x=>x.id===d.id);
    if(state.user?.uid!==owner)return;
    if(!mirrored||orderRecipient(mirrored)!==contactE164(phone)||mirrored.site_contact_consent!==consent||!mirrored.site_contact_revision){setUncertain(true);toast.warning('Espelho do contato ainda não confirmado.');return;}
   }else{
    const {patch,linked}=planOrderContactCorrection({delivery:d,customer:c,phone,consent:eligible&&consent,scope,confirmedIdentity:ack,nonce:crypto.randomUUID()});
    await snapshot.updateDelivery(d.id,patch,linked,baseline.current!.revision);
   }
   if(useAppStore.getState().user?.uid!==owner)return;
   toast.success('Contato corrigido. Nenhum aviso anterior reenviado.');onClose();
  }catch{setUncertain(true);toast.error('Não foi possível confirmar a correção. Consulte o pedido antes de tentar novamente.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <FilterSheet title="Corrigir telefone" closeLabel="Fechar correção" headerIcon={<Phone size={20}/>} onClose={()=>{if(!lock.current)onClose();}}>
  <div className="rounded-2xl border border-sky-500/20 bg-sky-500/[.06] p-3 text-xs"><p className="text-zinc-400">Destinatário atual · {site?'Site':'Pedido Entregas'}</p><p className="mt-1 text-base font-black">{maskContact(original.current.phone)}</p><p className="mt-1 text-zinc-400">O cadastro do cliente não substitui automaticamente o contato do pedido.</p></div>
  <label className="block text-xs font-bold text-zinc-300">Novo telefone<input aria-label="Novo telefone" type="tel" inputMode="tel" value={phone} onChange={e=>{setPhone(formatBrazilPhone(e.target.value));setConsent(false);setAck(false);}} disabled={busy||uncertain} placeholder="(34) 99999-9999" className="mt-2 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-base text-zinc-100"/></label>
  {customer&&contactE164(customer.phone)&&<button type="button" disabled={busy||uncertain} onClick={()=>{setPhone(formatBrazilPhone(customer.phone));setConsent(false);setAck(false);}} className="min-h-11 w-full rounded-xl border border-zinc-700 text-xs font-bold text-sky-300">Usar contato do cadastro · {maskContact(customer.phone)}</button>}
  <fieldset disabled={busy||uncertain} className="space-y-2 rounded-xl border border-zinc-800 p-3 text-xs"><legend className="px-1 font-bold text-zinc-300">Aplicar correção em</legend>
   <label className="flex min-h-10 items-center gap-2"><input type="radio" name="contact-scope" checked={scope==='order'} onChange={()=>{setScope('order');setAck(false);}} className="accent-sky-400"/>Somente neste pedido</label>
   {!site&&customer&&<><label className="flex min-h-10 items-center gap-2"><input type="radio" name="contact-scope" checked={scope==='customer'} onChange={()=>{setScope('customer');setAck(false);}} className="accent-sky-400"/>Pedido e cadastro do cliente</label>{scope==='customer'&&<label className="flex items-start gap-2 text-zinc-300"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-sky-400"/>Confirmei que é a mesma pessoa e que o novo número pertence ao cliente vinculado. Os demais contatos serão preservados.</label>}</>}
   {site&&<p className="text-zinc-400">O Site confirma a revisão do pedido. Alterar o cadastro comercial exige a autoridade do Site.</p>}
  </fieldset>
  <label className="flex items-start gap-2 rounded-xl border border-emerald-500/20 p-3 text-xs text-zinc-200"><input type="checkbox" checked={consent&&eligible} onChange={e=>setConsent(e.target.checked)} disabled={!valid||!eligible||busy||uncertain} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-500"/>O destinatário autorizou avisos neste novo telefone.</label>
  <p className="text-[11px] text-zinc-400">Sem autorização, os avisos ficam desativados. Não altera rota, pagamento ou conclusão, nem reenvia avisos anteriores.</p>
  {(!current||scope==='customer'&&!customerCurrent||uncertain||externalUnsupported)&&<p role="alert" className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">{externalUnsupported?'A origem integrada exige correção pela autoridade correspondente.':'A revisão mudou ou não foi confirmada. Feche e consulte o pedido antes de repetir.'}</p>}
  <button type="button" disabled={!ready||busy} onClick={()=>void save()} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40">{busy?'Aguardando confirmação…':'Confirmar correção'}</button>
 </FilterSheet>;
}
