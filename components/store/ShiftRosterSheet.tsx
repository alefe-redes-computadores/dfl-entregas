'use client';
import {useRef,useState} from 'react';
import {Bike,Users,CheckCircle2} from 'lucide-react';
import {useAppStore} from '@/store/useAppStore';
import {FilterSheet} from '@/components/ui/FilterSheet';
import {shiftRevision} from '@/lib/operation/shift-context';
import {settlementReminderMode} from '@/lib/motoboy-settlement-tasks';
import {toast} from '@/lib/operational-toast';
import {buildPeople} from '@/lib/people';
import {ProfileAvatar} from '@/components/customers/ProfileAvatar';

export function ShiftRosterSheet({mode,onClose,onConfirmed}:{mode:'open'|'edit';onClose:()=>void;onConfirmed?:()=>void}){
 const settings=useAppStore(s=>s.storeSettings),motoboys=useAppStore(s=>s.motoboys),members=useAppStore(s=>s.teamMembers),uid=useAppStore(s=>s.user?.uid);
 const update=useAppStore(s=>s.updateStoreSettings);
 const initial=useRef({uid,revision:shiftRevision(settings)});
 const previous=settings.settlementShift?.roster;
 const [drivers,setDrivers]=useState<string[]>(()=>mode==='edit'?(previous?.motoboyIds||[]):motoboys.filter(m=>m.active).map(m=>m.id));
 const [team,setTeam]=useState<string[]>(()=>mode==='edit'?(previous?.teamMemberIds||[]):members.filter(m=>m.active).map(m=>m.id));
 const lock=useRef(false);const [busy,setBusy]=useState(false);
 const stale=uid!==initial.current.uid||shiftRevision(settings)!==initial.current.revision;
 const activeDrivers=motoboys.filter(m=>m.active),activeTeam=members.filter(m=>m.active);
// GR07: quem é a mesma pessoa nas duas funções (vínculo confirmado) entra uma vez só, como motoboy.
 const {motoboyByMember,memberByMotoboy}=buildPeople(members,motoboys);
 const asDriver=(memberId:string)=>{const courier=motoboyByMember.get(memberId);return Boolean(courier&&courier.active&&drivers.includes(courier.id));};
 const presentTeam=team.filter(id=>!asDriver(id));
 const listedTeam=activeTeam.filter(m=>!asDriver(m.id));
 const unavailableDrivers=drivers.filter(id=>!activeDrivers.some(m=>m.id===id)),unavailableTeam=presentTeam.filter(id=>!activeTeam.some(m=>m.id===id));
 const toggle=(id:string,values:string[],set:(value:string[])=>void)=>set(values.includes(id)?values.filter(v=>v!==id):[...values,id]);
 const save=async()=>{
  if(lock.current||stale||unavailableDrivers.length||unavailableTeam.length)return;
  lock.current=true;setBusy(true);
  try{
   await update(mode==='open'?{isOpen:true}:{},{motoboyIds:drivers,teamMemberIds:presentTeam,expectedRevision:initial.current.revision});
   if(useAppStore.getState().user?.uid!==initial.current.uid)return;
   toast.success(mode==='open'?'Expediente aberto.':'Equipe do expediente atualizada.');onConfirmed?.();onClose();
  }catch(error){toast.error(error instanceof Error?error.message:'Não foi possível confirmar a equipe.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <FilterSheet title={mode==='open'?'Abrir expediente':'Equipe do expediente'} closeLabel="Fechar conferência" onClose={()=>{if(!lock.current)onClose();}}>
  <p className="text-xs leading-relaxed text-zinc-400">{mode==='open'?'A lista começa com os cadastros ativos. Confira quem está presente antes de confirmar a abertura.':'Atualize as pessoas presentes. As seleções anteriores permanecem no histórico deste expediente.'} Nenhum pagamento é gerado por esta ação.</p>
  {stale&&<p role="alert" className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">O expediente mudou. Feche e reabra a conferência.</p>}
  <h3 className="flex items-center gap-2 text-xs font-bold text-zinc-200"><Bike size={16} className="text-emerald-300"/>Motoboys · {drivers.length} selecionados</h3>
  {activeDrivers.map(m=><label key={m.id} className="flex min-h-12 items-center gap-3 rounded-xl border border-zinc-800 px-3 py-2"><ProfileAvatar value={m.avatar} fallbackIcon="bike" className="h-8 w-8 shrink-0"/><span className="min-w-0 flex-1"><b className="block truncate text-xs">{m.name}</b>{memberByMotoboy.get(m.id)?.active&&<small className="block text-[10px] text-violet-300">Também da equipe · conta uma vez</small>}<small className="text-[10px] text-zinc-400">{{shift:'Fixo · acerto no fechamento',route:'Avulso · por rota',review:'Regra a conferir',none:'Sem acerto obrigatório'}[settlementReminderMode(m)]}</small></span><input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={drivers.includes(m.id)} onChange={()=>toggle(m.id,drivers,setDrivers)} disabled={busy||stale}/></label>)}
  {!activeDrivers.length&&<p className="text-xs text-zinc-500">Nenhum motoboy ativo no cadastro.</p>}
  {unavailableDrivers.map(id=><button key={id} type="button" onClick={()=>toggle(id,drivers,setDrivers)} disabled={busy||stale} className="min-h-11 w-full rounded-xl border border-amber-500/25 text-xs text-amber-300">Remover seleção indisponível · {motoboys.find(m=>m.id===id)?.name||'Motoboy não localizado'}</button>)}
  <h3 className="flex items-center gap-2 text-xs font-bold text-zinc-200"><Users size={16} className="text-violet-300"/>Equipe interna · {presentTeam.length} selecionados</h3>
  {listedTeam.map(m=><label key={m.id} className="flex min-h-11 items-center gap-3 rounded-xl border border-zinc-800 px-3 py-2"><span className="flex-1 truncate text-xs font-bold">{m.name}</span><input type="checkbox" className="h-5 w-5 accent-violet-500" checked={team.includes(m.id)} onChange={()=>toggle(m.id,team,setTeam)} disabled={busy||stale}/></label>)}
  {!activeTeam.length&&<p className="text-xs text-zinc-500">Nenhum integrante ativo no cadastro.</p>}
  {unavailableTeam.map(id=><button key={id} type="button" onClick={()=>toggle(id,team,setTeam)} disabled={busy||stale} className="min-h-11 w-full rounded-xl border border-amber-500/25 text-xs text-amber-300">Remover seleção indisponível · {members.find(m=>m.id===id)?.name||'Integrante não localizado'}</button>)}
  <div className="grid grid-cols-2 gap-2"><button type="button" onClick={onClose} disabled={busy} className="min-h-11 rounded-xl border border-zinc-700 text-xs font-bold">Cancelar</button><button type="button" onClick={()=>void save()} disabled={busy||stale||Boolean(unavailableDrivers.length+unavailableTeam.length)} aria-busy={busy} className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-emerald-500 px-2 text-xs font-black text-zinc-950 disabled:opacity-50"><CheckCircle2 size={15}/>{busy?'Confirmando…':mode==='open'?'Confirmar abertura':'Confirmar equipe'}</button></div>
 </FilterSheet>;
}
