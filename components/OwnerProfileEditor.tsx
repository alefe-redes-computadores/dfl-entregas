'use client';
import { useRef, useState } from 'react';
import { Camera, Check, ChevronDown, Link2, RotateCcw } from 'lucide-react';
import { toast } from '@/lib/operational-toast';
import { useAppStore } from '@/store/useAppStore';
import { useOwnerProfile } from '@/store/useOwnerProfile';
import { isSuperadminUid } from '@/lib/access/roles';
import { validProfilePhoto } from '@/lib/operation/owner-profile';
import { TeamMemberAvatar } from '@/components/team/TeamMemberAvatar';

async function thumbnail(file: File) {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024) throw Error('Escolha JPG, PNG ou WebP de até 12 MB.');
  const url=URL.createObjectURL(file);
  try {
    const image=new Image(); image.src=url; await image.decode();
    if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>48_000_000) throw Error('Imagem muito grande.');
    const canvas=document.createElement('canvas'); canvas.width=160; canvas.height=160;
    const ctx=canvas.getContext('2d'); if(!ctx) throw Error('Não foi possível preparar a foto.');
    const side=Math.min(image.naturalWidth,image.naturalHeight);
    ctx.fillStyle='#18181b';ctx.fillRect(0,0,160,160);
    ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,160,160);
    for(const quality of [.82,.65,.48,.3]) {const data=canvas.toDataURL('image/jpeg',quality);if(validProfilePhoto(data))return data;}
    throw Error('Não foi possível reduzir a foto.');
  } finally {URL.revokeObjectURL(url);}
}
export function OwnerProfileEditor(){
  const user=useAppStore(s=>s.user),members=useAppStore(s=>s.teamMembers);
  const {uid,profile,status,saving,save,load}=useOwnerProfile();
  const input=useRef<HTMLInputElement>(null);const lock=useRef(false);const [processing,setProcessing]=useState(false);const [choosing,setChoosing]=useState(false);
  if(!isSuperadminUid(user?.uid))return null;
  const current=uid===user?.uid?profile:null;
  const ready=uid===user?.uid&&status==='ready';
  const busy=saving||processing;
  const persist=async(patch:Parameters<typeof save>[0])=>{
    if(lock.current||!ready)return;
    lock.current=true;setProcessing(true);
    try {await save(patch);toast.success('Perfil atualizado.');}
    catch(error){toast.error(error instanceof Error?error.message:'Não foi possível salvar o perfil.');}
    finally{lock.current=false;setProcessing(false);}
  };
  const changePhoto=async(file?:File)=>{
    if(!file||lock.current||!ready)return;
    lock.current=true;setProcessing(true);
    try{const photoData=await thumbnail(file);if(useAppStore.getState().user?.uid!==uid)throw Error('Sessão alterada.');await save({photoData});toast.success('Foto atualizada.');}
    catch(error){toast.error(error instanceof Error?error.message:'Não foi possível salvar a foto.');}
    finally{lock.current=false;setProcessing(false);if(input.current)input.current.value='';}
  };
  return <section aria-label="Identidade visual" className="mt-5 space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-3">
    <p className="text-xs font-black text-zinc-100">Sua identidade visual</p>
    <p className="text-[11px] leading-relaxed text-zinc-400">A foto do Google é o padrão. A foto personalizada é uma miniatura privada. O vínculo visual não concede permissões.</p>
    {!ready?<button type="button" disabled={status==='loading'} onClick={()=>void load(user?.uid)} className="min-h-10 w-full rounded-xl border border-zinc-700 px-2 text-xs font-bold text-zinc-300 disabled:opacity-50">{status==='loading'?'Carregando perfil…':'Carregar perfil privado'}</button>:<>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>void changePhoto(e.target.files?.[0])}/>
    <button type="button" disabled={busy} onClick={()=>input.current?.click()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/10 text-xs font-black text-emerald-300 disabled:opacity-50"><Camera size={16}/>{busy?'Salvando…':'Alterar foto'}</button>
    {current?.photoData&&<button type="button" disabled={busy} onClick={()=>void persist({photoData:null})} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 text-xs font-bold text-zinc-300 disabled:opacity-50"><RotateCcw size={15}/>Usar foto do Google</button>}
    <div className="space-y-2"><p className="flex items-center gap-2 text-xs font-bold text-zinc-300"><Link2 size={15}/>Meu cadastro na equipe</p>
      <button type="button" disabled={busy} aria-expanded={choosing} aria-label="Vínculo visual com integrante da equipe" onClick={()=>setChoosing(v=>!v)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-left text-xs text-zinc-100 disabled:opacity-50"><span>{members.find(m=>m.id===current?.linkedMemberId)?.name||'Sem vínculo visual'}</span><ChevronDown size={15} className={choosing?'rotate-180':''}/></button>
      {choosing&&<div className="max-h-48 space-y-1 overflow-y-auto overscroll-contain"><button type="button" disabled={busy} onClick={()=>{setChoosing(false);void persist({linkedMemberId:null});}} className="min-h-10 w-full rounded-xl border border-zinc-800 text-xs text-zinc-300">Sem vínculo visual</button>{members.filter(m=>m.active||m.id===current?.linkedMemberId).map(m=><button type="button" key={m.id} disabled={busy||!m.active} onClick={()=>{setChoosing(false);void persist({linkedMemberId:m.id});}} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-zinc-800 px-2 text-left text-xs text-zinc-100 disabled:opacity-50"><TeamMemberAvatar member={m}/><span className="flex-1">{m.name}{!m.active?' (inativo)':''}</span>{m.id===current?.linkedMemberId&&<Check size={16} className="text-emerald-300"/>}</button>)}</div>}
    </div></>}
  </section>;
}
