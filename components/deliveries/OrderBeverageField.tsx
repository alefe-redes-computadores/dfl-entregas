'use client';
import { useId,useMemo,useRef,useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle,Check,ChevronDown,GlassWater,Minus,Plus,Search,X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { beverageDraftChoices,changeBeverageDraftQuantity,reviewBeverageField } from '@/lib/operation/beverage-normalization';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

type Props={value:string;onChange:(value:string)=>void};

/** One draft editor for creation and edit; the legacy field stays authoritative. */
export function OrderBeverageField({value,onChange}:Props){
 const id=useId(),panel=useRef<HTMLElement>(null),close=useRef<HTMLButtonElement>(null);
 const [editor,setEditor]=useState<{base:string;draft:string}|null>(null);
 const [search,setSearch]=useState('');
 const products=useAppStore(s=>s.stockProducts);
 const draft=editor?.draft??value;
 const preview=useMemo(()=>reviewBeverageField(draft),[draft]);
 const choices=useMemo(()=>beverageDraftChoices(products,draft),[products,draft]);
 const counts=useMemo(()=>new Map(preview.tokens.map(t=>[t.name,t.qty])),[preview.tokens]);
 const query=search.trim().toLocaleLowerCase('pt-BR');
 const displayed=choices.filter(name=>!query||name.toLocaleLowerCase('pt-BR').includes(query));
 const [limit,setLimit]=useState(24);
 const stale=editor!==null&&editor.base!==value;
 const dismiss=()=>setEditor(null);
 useOperationalDialog(panel,dismiss,{enabled:editor!==null,priority:360,initialFocus:close});
 const adjust=(name:string,delta:1|-1)=>setEditor(previous=>previous?{...previous,draft:changeBeverageDraftQuantity(previous.draft,name,delta)}:previous);
 return <div className="flex min-w-0 flex-col gap-1.5">
   <label htmlFor={id} className="text-xs font-semibold text-zinc-400">Bebidas</label>
   <div className="flex min-w-0 gap-1.5">
     <input id={id} type="text" placeholder="Ex: 1 Coca 2L" value={value} onChange={e=>onChange(e.target.value)} className="h-14 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"/>
     <button type="button" aria-label="Selecionar bebidas" aria-haspopup="dialog" aria-expanded={editor!==null} onClick={()=>{setSearch('');setLimit(24);setEditor({base:value,draft:value});}} className="grid h-14 w-12 shrink-0 place-items-center rounded-xl border border-sky-500/25 bg-sky-500/[.06] text-sky-300"><span className="flex items-center gap-0.5"><GlassWater size={18}/><ChevronDown size={12}/></span></button>
   </div>
   {editor!==null&&typeof document!=='undefined'&&createPortal(
   <div className="fixed inset-0 z-[360] flex items-end justify-center overflow-hidden bg-black/75 backdrop-blur-sm" onClick={dismiss}>
    <section ref={panel} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} onClick={e=>e.stopPropagation()} className="flex max-h-[calc(100dvh-12px)] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-zinc-700 bg-zinc-950 shadow-2xl">
      <div className="shrink-0 border-b border-zinc-800 p-4">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-zinc-700"/>
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-500/10 text-sky-300"><GlassWater size={22}/></span><div className="min-w-0 flex-1"><h2 id={id+'-title'} className="text-lg font-black text-zinc-100">Bebidas do pedido</h2><p className="mt-0.5 text-xs text-zinc-400">Ajuste as quantidades antes de confirmar.</p></div><button ref={close} type="button" onClick={dismiss} aria-label="Fechar seletor de bebidas" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-zinc-800 text-zinc-400"><X size={20}/></button></div>
        <div className="mt-4 flex h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3"><Search size={17} className="shrink-0 text-zinc-500"/><input aria-label="Buscar bebida" placeholder="Buscar no catálogo" value={search} onChange={e=>{setSearch(e.target.value);setLimit(24);}} className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none"/></div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4">
        <p className="text-xs font-bold text-zinc-400">Bebidas disponíveis e identificadas</p>
        {!displayed.length&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Nenhuma descrição encontrada. Você pode informar a bebida no campo abaixo.</p>}
        {displayed.slice(0,limit).map(name=>{const count=counts.get(name)||0;return <div key={name} className={'flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2 '+(count?'border-sky-500/25 bg-sky-500/[.06]':'border-zinc-800 bg-zinc-900/45')}><span className="min-w-0 flex-1 break-words text-xs font-bold text-zinc-100">{name}</span><div className="flex shrink-0 items-center gap-2"><button type="button" disabled={count===0||stale} aria-label={'Diminuir '+name} onClick={()=>adjust(name,-1)} className="grid h-11 w-11 place-items-center rounded-xl border border-zinc-700 text-zinc-300 disabled:opacity-30"><Minus size={18}/></button><span className="min-w-[2ch] text-center text-sm font-black tabular-nums text-zinc-100">{count}</span><button type="button" disabled={count>=999||stale} aria-label={'Aumentar '+name} onClick={()=>adjust(name,1)} className="grid h-11 w-11 place-items-center rounded-xl bg-sky-500/15 text-sky-300 disabled:opacity-30"><Plus size={18}/></button></div></div>;})}
        {displayed.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+24)} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold text-sky-300">Mostrar mais bebidas</button>}
        <label className="block pt-3 text-xs font-bold text-zinc-300" htmlFor={id+'-draft'}>Descrição completa do pedido</label>
        <textarea id={id+'-draft'} rows={3} value={draft} onChange={e=>setEditor(previous=>previous?{...previous,draft:e.target.value}:previous)} className="w-full resize-y rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-sm text-zinc-100 outline-none focus:border-sky-400" placeholder="Adicione outra bebida ou revise o texto original"/>
        {preview.unresolved.length>0&&<div className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.06] p-3 text-xs text-amber-200"><AlertTriangle size={16} className="shrink-0"/><span>{preview.unresolved.length} descrição(ões) para conferir. O texto informado será preservado.</span></div>}
        {stale&&<p role="alert" className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">O pedido mudou enquanto o seletor estava aberto. Feche e abra novamente para não sobrescrever as alterações.</p>}
      </div>
      <div className="shrink-0 border-t border-zinc-800 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <p className="mb-3 flex justify-between text-xs text-zinc-400"><span>Unidades identificadas</span><strong className="text-zinc-100 tabular-nums">{preview.tokens.reduce((sum,t)=>sum+t.qty,0)}</strong></p>
        <button type="button" disabled={stale||draft.length>5000} onClick={()=>{if(stale||draft.length>5000)return;onChange(draft);dismiss();}} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40"><Check size={18}/>Confirmar bebidas</button>
      </div>
    </section>
   </div>,document.body)}
 </div>;
}
