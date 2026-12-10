'use client';
import { useMemo,useRef,useState } from 'react';
import { Camera,ClipboardList,AlertTriangle } from 'lucide-react';
import { FilterSheet } from '@/components/ui/FilterSheet';
import { readPurchaseReceipt, RECEIPT_TEXT_LIMIT, type ReceiptItem } from '@/lib/operation/purchase-receipt';
import { hasReceiptOcr,readReceiptPhoto } from '@/lib/native/receipt-ocr';
const money=(n:number)=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function ReceiptImportSheet({onClose,onApply}:{onClose:()=>void;onApply:(items:ReceiptItem[])=>boolean}){
  const [raw,setRaw]=useState(''),[ack,setAck]=useState(false),[reading,setReading]=useState(false),[error,setError]=useState('');
  const lock=useRef(false),active=useRef(true);
  const parsed=useMemo(()=>readPurchaseReceipt(raw),[raw]);
  const change=(value:string)=>{setRaw(value);setAck(false);setError('');};
  const close=()=>{if(lock.current)return;active.current=false;onClose();};
  const photo=async()=>{
    if(lock.current)return;
    lock.current=true;setReading(true);setError('');
    try{const result=await readReceiptPhoto();if(result!==null&&active.current)change(result);}
    catch{if(active.current)setError('Não foi possível ler a foto. Tente uma imagem nítida ou cole o texto.');}
    finally{lock.current=false;setReading(false);}
  };
  return <FilterSheet title="Importar cupom" closeLabel="Fechar importação" onClose={close}>
    <p className="text-xs leading-relaxed text-zinc-400">Transforme o cupom em itens da compra. Confira quantidades, preços, descontos e embalagens antes de registrar. Nenhuma entrada física é lançada aqui.</p>
    {hasReceiptOcr()?<button type="button" disabled={reading||Boolean(raw.trim())} onClick={()=>void photo()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500/15 text-sm font-bold text-amber-200 disabled:opacity-50"><Camera size={19}/>{reading?'Lendo foto…':'Escolher foto do cupom'}</button>:<p className="rounded-xl border border-zinc-800 p-3 text-xs text-zinc-400">Neste ambiente, copie o texto reconhecido pelo seu aparelho e cole abaixo. A leitura direta da foto requer o APK compatível.</p>}
    <label className="block text-xs font-bold text-zinc-200">Texto do cupom<textarea aria-label="Texto do cupom" value={raw} onChange={e=>change(e.target.value)} disabled={reading} maxLength={RECEIPT_TEXT_LIMIT+1} rows={5} placeholder="Ex.: ARROZ 2 UN X 10,00 20,00" className="mt-2 w-full resize-y rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 outline-none focus:border-amber-500"/></label>
    {raw&&<button type="button" disabled={reading} onClick={()=>change('')} className="min-h-10 text-xs font-bold text-zinc-400">Limpar texto e escolher outra foto</button>}
    {(error||parsed.error)&&<p role="alert" className="rounded-xl bg-red-500/10 p-3 text-xs text-red-300">{error||parsed.error}</p>}
    {!!parsed.items.length&&<section aria-label="Itens reconhecidos" className="space-y-2">
      <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[.06] p-3"><ClipboardList size={19} className="shrink-0 text-emerald-300"/><div className="flex-1"><b className="block text-sm text-zinc-100">{parsed.items.length} itens para revisar</b><span className="text-xs text-zinc-400">Subtotal reconhecido</span></div><strong className="text-base text-emerald-300">{money(parsed.subtotalCents)}</strong></div>
      {parsed.items.map((item,i)=><article key={item.lines.join('-')} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3"><div className="flex items-start gap-2"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-zinc-800 text-[10px] font-bold text-zinc-400">{i+1}</span><div className="min-w-0 flex-1"><b className="block break-words text-sm text-zinc-100">{item.name}</b><p className="mt-1 text-xs text-zinc-400">{item.quantity.toLocaleString('pt-BR',{maximumFractionDigits:4})} {item.unit} × {money(item.unitCents)}</p><p className="mt-1 text-[10px] text-zinc-500">Linhas {item.lines.join(', ')}</p></div><b className="shrink-0 text-sm text-emerald-300">{money(item.totalCents)}</b></div></article>)}
    </section>}
    {raw.trim()&&!parsed.items.length&&!parsed.error&&<p role="status" className="text-xs text-amber-200">Nenhum item com quantidade, unidade, preço e total consistentes foi reconhecido. Corrija o texto ou preencha a compra manualmente.</p>}
    {parsed.declaredTotalCents!==null&&<div className="rounded-xl border border-zinc-700 p-3 text-xs text-zinc-300">Total indicado no cupom: <b>{money(parsed.declaredTotalCents)}</b>{parsed.declaredTotalCents!==parsed.subtotalCents&&<p className="mt-1 text-amber-300">Subtotal diferente. Confira descontos, taxas e itens não reconhecidos.</p>}</div>}
    {!!parsed.unrecognized.length&&<details className="rounded-xl border border-amber-500/25 bg-amber-500/[.05] p-3"><summary className="cursor-pointer text-xs font-bold text-amber-200"><AlertTriangle size={14} className="mr-1 inline"/>{parsed.unrecognized.length} linhas não interpretadas</summary><p className="my-2 text-xs text-zinc-400">Podem ser cabeçalhos, descontos ou produtos não lidos. Nenhuma dessas linhas será lançada automaticamente.</p><div className="max-h-48 overflow-y-auto text-xs text-zinc-300">{parsed.unrecognized.map(row=><p key={row.line} className="break-all border-t border-zinc-800 py-1">{row.line}. {row.text}</p>)}</div></details>}
    {!!parsed.items.length&&<label className="flex gap-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-300"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} disabled={reading} className="h-5 w-5 shrink-0 accent-emerald-500"/>Conferi os itens com o cupom original. Vou completar manualmente os itens, descontos ou valores que faltarem.</label>}
    <button type="button" disabled={reading||!ack||!parsed.items.length||Boolean(parsed.error)} onClick={()=>{if(lock.current)return;if(onApply(parsed.items)){active.current=false;onClose();}}} className="min-h-12 w-full rounded-xl bg-emerald-500 text-sm font-black text-zinc-950 disabled:opacity-40">Adicionar à compra</button>
  </FilterSheet>;
}
