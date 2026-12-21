'use client';
import {useEffect,useMemo,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Building2,ChevronRight,Plus,RefreshCw} from 'lucide-react';
import {useAppStore} from '@/store/useAppStore';
import {ownerPlaceRepository} from '@/lib/customer-places-client';
import {placeAddress,placeSearchKey,unitLabel,type CustomerPlace} from '@/lib/customer-places';
import {withCurrentOperationalReturnTo} from '@/lib/native/navigation';
type State={uid:string;rows:CustomerPlace[];status:'loading'|'error'|'ready'};
export function RegisteredPlaces({query='',customerId='',addressId='',onSelectPlace}:{query?:string;customerId?:string;addressId?:string;onSelectPlace?:(place:CustomerPlace)=>void}){
 const router=useRouter(),uid=useAppStore(s=>s.user?.uid);
 const [state,setState]=useState<State|null>(null),[attempt,setAttempt]=useState(0),[limit,setLimit]=useState(30);
 useEffect(()=>{
  if(!uid)return;let alive=true;setState({uid,rows:[],status:'loading'});
  ownerPlaceRepository(uid).list().then(rows=>{if(alive&&useAppStore.getState().user?.uid===uid)setState({uid,rows,status:'ready'});}).catch(()=>{if(alive)setState({uid,rows:[],status:'error'});});
  return ()=>{alive=false;};
 },[uid,attempt]);
 useEffect(()=>setLimit(30),[query,uid]);
 const ready=Boolean(state&&state.uid===uid&&state.status==='ready');
 const rows=useMemo(()=>{const term=placeSearchKey(query);return ready?(state?.rows||[]).filter(p=>!term||term.split(' ').every(token=>placeSearchKey([p.name,...p.aliases,placeAddress(p),...p.units.map(unitLabel)].join(' ')).includes(token))):[];},[ready,state,query]);
 const open=(id?:string)=>{
  const params=new URLSearchParams(id?{id}:{create:'1'});
  if(customerId&&addressId){params.set('customer',customerId);params.set('addressId',addressId);}
  router.push(withCurrentOperationalReturnTo('/clientes/local?'+params.toString(),true));
 };
 return <section aria-label="Locais cadastrados" className="space-y-2">
  <div className="flex items-center justify-between gap-2 px-1"><div><h2 className="text-sm font-black text-zinc-100">Locais cadastrados</h2><p className="mt-1 text-[10px] text-zinc-400">{ready?(state?.rows.length??0)+' locais físicos confirmados':'Condomínios, residenciais e estabelecimentos'}</p></div>{!onSelectPlace&&<button type="button" onClick={()=>open()} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 text-xs font-bold text-sky-300"><Plus size={15}/>Novo local</button>}</div>
  {state&&state.uid===uid&&state.status==='error'?<div className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200"><p>Não foi possível consultar os locais. Os endereços dos clientes continuam disponíveis abaixo.</p><button type="button" onClick={()=>setAttempt(v=>v+1)} className="mt-2 flex min-h-10 items-center gap-2 text-sky-300"><RefreshCw size={15}/>Tentar novamente</button></div>:!ready?<p role="status" className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Consultando locais confirmados…</p>:<>
   {rows.slice(0,limit).map(p=><button key={p.id} type="button" onClick={()=>onSelectPlace?onSelectPlace(p):open(p.id)} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-sky-500/15 bg-sky-500/[.04] p-3 text-left"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-300"><Building2 size={20}/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm text-zinc-100">{p.name}</strong><small className="mt-1 block break-words text-[11px] text-zinc-400">{placeAddress(p)}</small><small className="mt-1 block text-[10px] text-sky-300">{p.units.length} {p.units.length===1?'unidade cadastrada':'unidades cadastradas'}</small></span><ChevronRight size={17} className="shrink-0 text-zinc-500"/></button>)}
   {!rows.length&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">{query?'Nenhum local cadastrado corresponde à pesquisa.':'Nenhum local físico cadastrado. Os destinos individuais permanecem preservados.'}</p>}
   {rows.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+30)} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold">Mostrar mais locais · {limit} de {rows.length}</button>}
  </>}
 </section>;
}
