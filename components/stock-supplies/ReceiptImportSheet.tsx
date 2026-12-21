'use client';
import {useMemo,useRef,useState} from 'react';
import {ScanLine,Package,AlertTriangle,Pencil,Trash2,Layers,Check} from 'lucide-react';
import {FilterSheet} from '@/components/ui/FilterSheet';
import {readPurchaseReceipt,groupReceiptItems,receiptFromSource,receiptCatalogSuggestion,receiptAccessKey,receiptKeyDigest,receiptDocumentEvidence,RECEIPT_TEXT_LIMIT,type ReceiptItem} from '@/lib/operation/purchase-receipt';
import {hasReceiptOcr,readReceiptPhoto} from '@/lib/native/receipt-ocr';
import type {StockProduct,StockReceiptDocument} from '@/types';
const money=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const price=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:4});
const qty=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:4});
const keyOf=(item:ReceiptItem)=>item.lines.join('-');
export function ReceiptImportSheet({onClose,onApply,products}:{onClose:()=>void;onApply:(items:ReceiptItem[],document:StockReceiptDocument)=>boolean;products:readonly StockProduct[]}){
  const [raw,setRaw]=useState(''),[ack,setAck]=useState(false),[reading,setReading]=useState(false),[error,setError]=useState(''),[verifyKey,setVerifyKey]=useState(false);
  const [advanced,setAdvanced]=useState(false),[split,setSplit]=useState<Record<string,boolean>>({}),[excluded,setExcluded]=useState<Record<string,boolean>>({}),[names,setNames]=useState<Record<string,string>>({}),[linked,setLinked]=useState<Record<string,string>>({}),[editing,setEditing]=useState('');
  const lock=useRef(false),active=useRef(true);
  const parsed=useMemo(()=>readPurchaseReceipt(raw),[raw]);
  const groups=useMemo(()=>groupReceiptItems(parsed.items),[parsed]);
  const rows=useMemo(()=>groups.flatMap(group=>split[keyOf(group)]?group.sources.map(receiptFromSource):[group]).filter(item=>!excluded[keyOf(item)]).map(item=>({...item,name:names[keyOf(item)]??item.name,catalogProductId:linked[keyOf(item)]})),[groups,split,excluded,names,linked]);
  const subtotal=rows.reduce((sum,item)=>sum+item.totalCents,0);
  const change=(value:string)=>{setRaw(value);setAck(false);setVerifyKey(false);setSplit({});setExcluded({});setNames({});setLinked({});setEditing('');setError('');};
  const close=()=>{if(lock.current)return;active.current=false;onClose();};
  const photo=async()=>{
    if(lock.current)return;
    lock.current=true;setReading(true);setError('');
    try{const result=await readReceiptPhoto();if(result!==null&&active.current){change(result);setAdvanced(false);}}
    catch{if(active.current)setError('Não foi possível ler a foto. Tente uma imagem nítida ou cole o texto.');}
    finally{lock.current=false;setReading(false);}
  };
  const invalid=rows.some(row=>!row.name.trim()||row.name.length>160);
  const key=useMemo(()=>receiptAccessKey(raw),[raw]);
  const apply=async()=>{
    if(lock.current||!ack||invalid||!rows.length||parsed.error)return;
    lock.current=true;setReading(true);setError('');
    try{
      const digest=verifyKey?await receiptKeyDigest(raw):undefined;
      if(verifyKey&&!digest){setError('Não foi possível conferir o identificador. Desmarque a opção para continuar sem detectar duplicidade fiscal.');return;}
      if(active.current&&onApply(rows,receiptDocumentEvidence(parsed,rows,digest))){active.current=false;onClose();}
    }catch{setError('Não foi possível preparar os itens. Seus dados foram mantidos.');}
    finally{lock.current=false;setReading(false);}
  };
  return <FilterSheet title="Importar cupom" headerIcon={<ScanLine size={22}/>} closeLabel="Fechar importação" onClose={close}>
    <p className="text-xs leading-relaxed text-zinc-400">Confira os produtos reconhecidos. A leitura prepara a compra; não movimenta estoque.</p>
    {hasReceiptOcr()?<button type="button" disabled={reading||Boolean(raw.trim())} onClick={()=>void photo()} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[.07] px-3 text-left text-sm font-bold text-amber-200 disabled:opacity-50"><ScanLine size={24}/><span>{reading?'Lendo foto…':'Escolher foto do cupom'}<small className="block font-normal text-zinc-400">Reconhecimento local no aparelho</small></span></button>:<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Cole o texto reconhecido pelo seu aparelho. A leitura direta da foto requer APK compatível.</p>}
    {(!raw.trim()&&!hasReceiptOcr()||advanced)?<div className="rounded-xl border border-zinc-800 p-3">
      <label className="block text-xs font-bold text-zinc-300">Texto do cupom<textarea aria-label="Texto do cupom" value={raw} onChange={e=>{setAdvanced(true);change(e.target.value);}} disabled={reading} maxLength={RECEIPT_TEXT_LIMIT+1} rows={5} placeholder="Ex.: ARROZ 2 UN X 10,00 20,00" className="mt-2 w-full resize-y rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 outline-none focus:border-amber-500"/></label>
      {!!raw&&<button type="button" disabled={reading} onClick={()=>change('')} className="min-h-10 text-xs font-bold text-zinc-400">Limpar texto e escolher outra foto</button>}
      <button type="button" disabled={reading||!raw.trim()} onClick={()=>setAdvanced(false)} className="ml-3 min-h-10 text-xs font-bold text-emerald-300">{parsed.items.length?'Revisar produtos':'Recolher texto'}</button>
    </div>:<button type="button" onClick={()=>setAdvanced(true)} className="min-h-10 rounded-xl border border-zinc-800 text-xs font-bold text-zinc-300">Texto do cupom · revisão avançada</button>}
    {(error||parsed.error)&&<p role="alert" className="rounded-xl bg-red-500/10 p-3 text-xs text-red-300">{error||parsed.error}</p>}
    {!!parsed.items.length&&<section aria-label="Itens reconhecidos" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-3"><h3 className="font-heading text-base font-black text-zinc-100">Itens reconhecidos</h3><b className="text-xs text-emerald-300">{rows.length} {rows.length===1?'item':'itens'} para revisar</b></div>
      {groups.filter(g=>split[keyOf(g)]).map(g=><button key={keyOf(g)} type="button" onClick={()=>{setSplit(s=>({...s,[keyOf(g)]:false}));setAck(false);}} className="flex min-h-10 items-center gap-2 text-xs font-bold text-emerald-300"><Layers size={15}/> Agrupar novamente · {g.name}</button>)}
      {rows.map(item=>{
        const id=keyOf(item),suggestion=receiptCatalogSuggestion(item,products),selected=products.find(p=>p.id===item.catalogProductId);
        const mixed=item.sources.some(s=>s.unit_price_10000!==item.sources[0].unit_price_10000||s.discount_cents>0||s.surcharge_cents>0);
        return <article key={id} className="rounded-2xl border border-zinc-800 bg-zinc-900/65 p-3" data-receipt-item={id}>
          <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-zinc-800 text-amber-300"><Package size={21}/></span><div className="min-w-0 flex-1"><b className="block break-words text-sm text-zinc-100">{item.name||'Nome a revisar'}</b><p className="mt-1 text-xs text-zinc-400">{qty(item.quantity)} {item.unit} {mixed?'· valores por linha':'× '+price(item.unitCents)}</p>{item.sources.length>1&&<p className="mt-1 text-[11px] font-semibold text-emerald-300">{item.sources.length} linhas agrupadas</p>}{item.code&&<p className="mt-1 break-all text-[10px] text-zinc-500">{item.codeKind==='gtin'?'GTIN validado':item.codeKind==='supplier'?'Código do fornecedor':'Código não validado'} · {item.code}</p>}</div><div className="shrink-0 text-right"><b className="text-sm text-zinc-100">{money(item.totalCents)}</b><div className="mt-1 flex justify-end"><button type="button" aria-label={'Editar '+item.name} onClick={()=>setEditing(v=>v===id?'':id)} className="grid h-9 w-9 place-items-center text-zinc-400"><Pencil size={16}/></button><button type="button" aria-label={'Excluir '+item.name} onClick={()=>{setExcluded(s=>({...s,[id]:true}));setAck(false);}} className="grid h-9 w-9 place-items-center text-zinc-400"><Trash2 size={16}/></button></div></div></div>
          {editing===id&&<label className="mt-2 block text-xs text-zinc-300">Nome do produto<input value={item.name} onChange={e=>{setNames(s=>({...s,[id]:e.target.value}));setLinked(s=>({...s,[id]:''}));setAck(false);}} className="mt-1 min-h-11 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100" maxLength={160}/></label>}
          {(item.sources.length>1||mixed)&&<details className="mt-2 rounded-lg bg-zinc-950/60 p-2"><summary className="cursor-pointer text-xs text-zinc-300">Detalhar valores originais</summary>{item.sources.map(source=><div key={source.lines.join('-')} className="mt-2 border-t border-zinc-800 pt-2 text-xs text-zinc-400"><p>Linhas {source.lines.join(', ')} · {qty(source.quantity)} {source.unit} × {price(source.unit_price_10000/100)}</p><p>Total {money(source.total_cents)}{source.discount_cents>0?' · desconto '+money(source.discount_cents):''}{source.surcharge_cents>0?' · acréscimo '+money(source.surcharge_cents):''}</p></div>)}{item.sources.length>1&&<button type="button" onClick={()=>{setSplit(s=>({...s,[id]:true}));setAck(false);}} className="mt-2 min-h-10 text-xs font-bold text-emerald-300">Separar lançamentos</button>}</details>}
          <div className="mt-2 border-t border-zinc-800 pt-2">{selected?<button type="button" className="flex min-h-10 w-full items-center gap-2 text-left text-xs font-bold text-emerald-300" onClick={()=>{setLinked(s=>({...s,[id]:''}));setAck(false);}}><Check size={15}/> {selected.name} · vínculo escolhido</button>:suggestion?<button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-emerald-500/10 px-2 text-left text-xs font-bold text-emerald-200" onClick={()=>{setLinked(s=>({...s,[id]:suggestion.id}));setAck(false);}}>Vincular {suggestion.name}</button>:<p className="text-[11px] text-amber-200">Vincular ao catálogo no formulário</p>}</div>
        </article>;
      })}
      {Object.values(excluded).some(Boolean)&&<button type="button" onClick={()=>{setExcluded({});setAck(false);}} className="min-h-10 text-xs font-bold text-zinc-300">Restaurar itens excluídos</button>}
    </section>}
    {raw.trim()&&!parsed.items.length&&!parsed.error&&<p role="status" className="text-xs text-amber-200">Nenhum item consistente foi reconhecido. Corrija o texto ou preencha a compra manualmente.</p>}
    {!!parsed.items.length&&<div className="flex gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/[.07] p-3 text-xs text-amber-200"><AlertTriangle size={19} className="shrink-0"/><div><b>Conferir itens e vínculos</b><p className="mt-1 text-zinc-400">Revise os valores e associe os produtos ao estoque. Descontos gerais não são distribuídos automaticamente.</p></div></div>}
    {!!parsed.unrecognized.length&&<details className="rounded-xl border border-amber-500/25 bg-amber-500/[.05] p-3"><summary className="cursor-pointer text-xs font-bold text-amber-200">{parsed.unrecognized.length} linhas não interpretadas</summary><p className="my-2 text-xs text-zinc-400">Podem ser cabeçalhos, descontos ou produtos não lidos. Nenhuma dessas linhas será lançada automaticamente.</p><div className="max-h-48 overflow-y-auto text-xs text-zinc-300">{parsed.unrecognized.map(row=><p key={row.line} className="break-all border-t border-zinc-800 py-1">{row.line}. {row.text}</p>)}</div></details>}
    {!!parsed.items.length&&<div className="space-y-1.5 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
      <div className="flex justify-between gap-2"><span>Subtotal reconhecido</span><b className="text-xl text-emerald-300">{money(subtotal)}</b></div>
      {parsed.itemDiscountCents>0&&<p>Descontos identificados nos itens: {money(parsed.itemDiscountCents)}</p>}
      {parsed.itemSurchargeCents>0&&<p>Acréscimos identificados nos itens: {money(parsed.itemSurchargeCents)}</p>}
      {parsed.declaredGrossCents!==null&&<p>Subtotal/valor declarado: {money(parsed.declaredGrossCents)}</p>}
      {parsed.documentDiscountCents>0&&<p>Desconto geral declarado (não alocado): {money(parsed.documentDiscountCents)}</p>}
      {parsed.documentSurchargeCents>0&&<p>Acréscimo geral declarado (não alocado): {money(parsed.documentSurchargeCents)}</p>}
      {parsed.declaredTotalCents!==null?<><p>Total declarado a pagar: {money(parsed.declaredTotalCents)}</p>{subtotal!==parsed.declaredTotalCents&&<p className="text-amber-300">Diferença entre seleção e cupom: {money(subtotal-parsed.declaredTotalCents)}. Corrija os valores no formulário.</p>}</>:<p className="text-amber-300">Total a pagar não confirmado pela leitura.</p>}
    </div>}
    {key&&!!rows.length&&<label className="flex gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={verifyKey} onChange={e=>{setVerifyKey(e.target.checked);setAck(false);}} disabled={reading} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi a chave fiscal terminada em {key.slice(-4)} com o cupom. Usar identificador protegido para procurar uma compra anterior. Não consulta a SEFAZ.</label>}
    {!!rows.length&&<label className="flex gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} disabled={reading} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi os itens com o cupom original. Vou completar manualmente os itens, descontos ou valores que faltarem.</label>}
    <button type="button" disabled={reading||!ack||!rows.length||invalid||Boolean(parsed.error)} onClick={()=>void apply()} className="min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40">Adicionar produtos à compra</button>
  </FilterSheet>;
}
