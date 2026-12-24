'use client';
import { useId,useMemo,useRef,useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle,Check,ChevronDown,ChevronRight,GlassWater,Minus,Plus,Search,X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { beverageDraftChoices,changeBeverageDraftQuantity,reviewBeverageField,beverageCatalogOptions,reconcileBeverageCatalogLinks,selectBeverageCatalogLink,type BeverageCatalogLink } from '@/lib/operation/beverage-normalization';
import { useOperationalDialog } from '@/hooks/useOperationalDialog';

/** Ícone semântico pelo texto do cadastro: formato (lata ou garrafa) e cor aproximada. */
function DrinkGlyph({name}:{name:string}){
 const text=name.toLocaleLowerCase('pt-BR');
 const can=/lata|350 ?ml|310 ?ml/.test(text);
 const tone=/zero|[aá]gua|diet/.test(text)?'text-zinc-300':/fanta|laranja/.test(text)?'text-orange-400':/kuat|guaran|lim[aã]o|sprite/.test(text)?'text-emerald-400':/coca|cola/.test(text)?'text-red-400':'text-sky-300';
 return <span aria-hidden="true" data-drink-shape={can?'lata':'garrafa'} className={'grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-zinc-800/70 '+tone}>
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">{can?<><rect x="7" y="3" width="10" height="18" rx="3"/><path d="M7 8h10M7 16h10"/></>:<><path d="M10 2h4v4l2 4v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10l2-4z"/><path d="M8 13h8M8 17h8"/></>}</svg>
 </span>;
}

type Props={value:string;onChange:(value:string)=>void;links?:BeverageCatalogLink[];onLinksChange?:(links:BeverageCatalogLink[])=>void};

/** One draft editor for creation and edit; the legacy field stays authoritative. */
export function OrderBeverageField({value,onChange,links,onLinksChange}:Props){
 const id=useId(),panel=useRef<HTMLElement>(null),close=useRef<HTMLButtonElement>(null);
 const [editor,setEditor]=useState<{base:string;baseLinks:string;draft:string;links:BeverageCatalogLink[]}|null>(null);
 const [search,setSearch]=useState('');
 const [showDescription,setShowDescription]=useState(false);

 const products=useAppStore(s=>s.stockProducts);
 const draft=editor?.draft??value;
 const preview=useMemo(()=>reviewBeverageField(draft),[draft]);
 const choices=useMemo(()=>beverageDraftChoices(products,draft),[products,draft]);
 const counts=useMemo(()=>new Map(preview.tokens.map(t=>[t.name,t.qty])),[preview.tokens]);
 const query=search.trim().toLocaleLowerCase('pt-BR');
 const displayed=choices.filter(name=>!query||name.toLocaleLowerCase('pt-BR').includes(query));
 const [limit,setLimit]=useState(24);
 const stale=editor!==null&&(editor.base!==value||editor.baseLinks!==JSON.stringify(links||[]));
 const dismiss=()=>setEditor(null);
 useOperationalDialog(panel,dismiss,{enabled:editor!==null,priority:360,initialFocus:close});
 const adjust=(name:string,delta:1|-1)=>setEditor(previous=>{
  if(!previous)return previous;
  const next=changeBeverageDraftQuantity(previous.draft,name,delta);
  return {...previous,draft:next,links:reconcileBeverageCatalogLinks(next,previous.links)};
 });
 const summary=reviewBeverageField(value);
 return <div className="flex min-w-0 flex-col gap-1">
   <div className="flex items-center justify-between gap-3">
     <h2 className="text-base font-bold text-zinc-50">Pedido</h2>
     <button type="button" aria-label="Selecionar bebidas" data-beverage-summary={value} aria-haspopup="dialog" aria-expanded={editor!==null} onClick={()=>{setSearch('');setLimit(24);setShowDescription(false);setEditor({base:value,baseLinks:JSON.stringify(links||[]),draft:value,links:reconcileBeverageCatalogLinks(value,links)});}} className="flex min-h-11 items-center gap-1 text-sm font-bold text-emerald-300"><Plus size={16} aria-hidden="true"/>Adicionar item</button>
   </div>
   {(summary.tokens.length>0||summary.unresolved.length>0)&&<ul className="space-y-1 text-sm text-zinc-100">
     {summary.tokens.map(token=><li key={token.name} className="break-words">{token.qty}× {token.name}</li>)}
     {summary.unresolved.map((piece,i)=><li key={'u'+i} className="break-words text-amber-200">{piece} · conferir</li>)}
   </ul>}
   {editor!==null&&typeof document!=='undefined'&&createPortal(
   <div className="fixed inset-0 z-[360] flex items-end justify-center overflow-hidden bg-black/75 backdrop-blur-sm" onClick={dismiss}>
    <section ref={panel} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} onClick={e=>e.stopPropagation()} className="flex max-h-[calc(100dvh-12px)] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-zinc-700 bg-zinc-950 shadow-2xl">
      <div className="shrink-0 border-b border-zinc-800 p-4">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-zinc-700"/>
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-500/10 text-sky-300"><GlassWater size={22}/></span><div className="min-w-0 flex-1"><h2 id={id+'-title'} className="text-lg font-black text-zinc-100">Bebidas do pedido</h2><p className="mt-0.5 text-xs text-zinc-400">Ajuste as quantidades antes de confirmar.</p></div><button ref={close} type="button" onClick={dismiss} aria-label="Fechar seletor de bebidas" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-zinc-800 text-zinc-400"><X size={20}/></button></div>
        <div className="mt-4 flex h-11 items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3"><Search size={17} className="shrink-0 text-zinc-500"/><input aria-label="Buscar bebida" placeholder="Buscar no catálogo" value={search} onChange={e=>{setSearch(e.target.value);setLimit(24);}} className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 outline-none"/></div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4">
                {!displayed.length&&<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Nenhuma descrição encontrada. Você pode informar a bebida no campo abaixo.</p>}
        {displayed.slice(0,limit).map(name=>{const count=counts.get(name)||0;const link=editor.links.find(l=>l.name===name);const options=onLinksChange&&count?beverageCatalogOptions(products,name):[];return <div key={name} className={'rounded-2xl px-2.5 py-2 '+(count?'bg-emerald-500/[.09]':'bg-zinc-900')}><div className="flex min-h-12 items-center gap-2.5"><DrinkGlyph name={name}/><span className="min-w-0 flex-1 break-words text-xs font-bold text-zinc-100">{name}<small className="block text-[11px] font-medium text-zinc-500">{/lata|350 ?ml|310 ?ml/i.test(name)?'Lata':'Garrafa'}</small></span><div className="flex shrink-0 items-center gap-2"><button type="button" disabled={count===0||stale} aria-label={'Diminuir '+name} onClick={()=>adjust(name,-1)} className="grid h-11 w-11 place-items-center rounded-full border border-zinc-700 text-zinc-300 disabled:opacity-30"><Minus size={18}/></button><span className="min-w-[2ch] text-center text-sm font-black tabular-nums text-zinc-100">{count}</span><button type="button" disabled={count>=999||stale} aria-label={'Aumentar '+name} onClick={()=>adjust(name,1)} className="grid h-11 w-11 place-items-center rounded-full border border-zinc-700 text-zinc-100 disabled:opacity-30"><Plus size={18}/></button></div></div>
          {link&&<div className="mt-1 flex items-center justify-between gap-2 border-t border-zinc-800 pt-2 text-[10px] text-emerald-300"><span className="min-w-0 break-words">Vínculo escolhido · {link.product_name}</span><button type="button" disabled={stale} onClick={()=>setEditor(p=>p?{...p,links:p.links.filter(l=>l.name!==name)}:p)} className="min-h-10 shrink-0 px-2 text-zinc-400">Desvincular</button></div>}
          {!link&&options.length===1&&<button type="button" disabled={stale} onClick={()=>setEditor(p=>p?{...p,links:selectBeverageCatalogLink(p.draft,p.links,name,options[0])}:p)} className="mt-1 min-h-10 w-full rounded-xl border border-sky-500/20 px-2 text-left text-[11px] font-bold text-sky-300">Vincular ao estoque · {options[0].name}</button>}
          {!link&&options.length>1&&<p className="mt-1 rounded-xl bg-amber-500/10 px-2 py-2 text-[10px] text-amber-200">Mais de um cadastro possui esta descrição. Confira o catálogo; nenhuma associação será feita automaticamente.</p>}
          {onLinksChange&&count>0&&!link&&!options.length&&<p className="mt-1 text-[10px] text-zinc-500">Sem vínculo com estoque · descrição preservada</p>}
        </div>;})}
        {displayed.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+24)} className="min-h-11 w-full rounded-xl border border-zinc-800 text-xs font-bold text-sky-300">Mostrar mais bebidas</button>}
        <button type="button" aria-expanded={showDescription} aria-controls={id+'-description-panel'} onClick={()=>setShowDescription(v=>!v)} className="flex min-h-11 w-full items-center gap-2 px-1 text-left text-xs font-bold text-sky-300"><Plus size={16}/><span className="flex-1">Adicionar bebida não cadastrada</span><ChevronDown size={15} className={showDescription?'rotate-180':''}/></button>
        {showDescription&&<div id={id+'-description-panel'} className="space-y-2">
        <label className="block text-xs font-bold text-zinc-300" htmlFor={id+'-draft'}>Descrição completa do pedido</label>
        <textarea id={id+'-draft'} rows={3} value={draft} onChange={e=>setEditor(previous=>previous?{...previous,draft:e.target.value,links:reconcileBeverageCatalogLinks(e.target.value,previous.links)}:previous)} className="w-full resize-y rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-sm text-zinc-100 outline-none focus:border-sky-400" placeholder="Adicione outra bebida ou revise o texto original"/><p className="text-[11px] text-zinc-500">Bebidas sem vínculo confirmado não geram baixa automática.</p></div>}
        <section aria-label="Prévia do resumo operacional" className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/35 p-3"><p className="text-[10px] font-bold text-zinc-400">Prévia do resumo operacional</p>{preview.tokens.length?preview.tokens.map(token=><p key={token.name} className="flex items-start gap-2 break-words text-xs text-zinc-200"><Check size={15} className="shrink-0 text-emerald-300"/><span>{token.qty} × {token.name}</span></p>):<p className="text-xs text-zinc-400">Nenhuma unidade identificada.</p>}{preview.unresolved.map((piece,i)=><p key={i} className="flex items-start gap-2 break-words text-xs text-amber-200"><AlertTriangle size={15} className="shrink-0"/><span>{piece} · conferir manualmente</span></p>)}</section>
        {preview.unresolved.length>0&&<div className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[.06] p-3 text-xs text-amber-200"><AlertTriangle size={16} className="shrink-0"/><span>{preview.unresolved.length} {preview.unresolved.length===1?'descrição':'descrições'} para conferir. O texto informado será preservado.</span></div>}
        {stale&&<p role="alert" className="rounded-xl border border-amber-500/25 p-3 text-xs text-amber-200">O pedido mudou enquanto o seletor estava aberto. Feche e abra novamente para não sobrescrever as alterações.</p>}
      </div>
      <div className="shrink-0 border-t border-zinc-800 p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <p className="mb-3 flex justify-between text-xs text-zinc-400"><span>Unidades identificadas</span><strong className="text-zinc-100 tabular-nums">{preview.tokens.reduce((sum,t)=>sum+t.qty,0)}</strong></p>
        <button type="button" disabled={stale||draft.length>5000} onClick={()=>{if(stale||draft.length>5000)return;onChange(draft);onLinksChange?.(reconcileBeverageCatalogLinks(draft,editor.links));dismiss();}} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-400 text-sm font-black text-zinc-950 disabled:opacity-40"><Check size={18}/>Confirmar bebidas</button>
      </div>
    </section>
   </div>,document.body)}
 </div>;
}
