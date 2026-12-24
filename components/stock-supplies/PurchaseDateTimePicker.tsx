'use client';
import { useState } from 'react';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { TemporalSelectionSheet, temporalTouch } from '@/components/ui/TemporalSelectionSheet';
import { splitLocalDateTime,brDateToIso } from '@/lib/operation/premium-temporal';
export function PurchaseDateTimePicker({value,onChange}:{value:string;onChange:(value:string)=>void}){
  const [open,setOpen]=useState(false);
  const parsed=splitLocalDateTime(value);
  return <><button type="button" aria-label="Selecionar data e hora da compra" onClick={()=>{temporalTouch();setOpen(true);}} className="dfl-temporal-trigger flex min-h-12 w-full items-center gap-3 rounded-xl border border-zinc-700/80 bg-zinc-950/80 px-3 text-left text-zinc-100 active:scale-[.99]"><CalendarDays size={19} className="shrink-0 text-amber-300"/><span className="min-w-0 flex-1 text-sm font-semibold tabular-nums">{parsed.date&&parsed.time?parsed.date+' às '+parsed.time:'Selecionar data e horário'}</span><ChevronRight size={17} className="text-zinc-500"/></button>{open&&<TemporalSelectionSheet title="Quando aconteceu a compra?" mode="datetime" pastOnly date={brDateToIso(parsed.date)||undefined} time={parsed.time} onClose={()=>setOpen(false)} onApply={next=>{onChange(next.date+'T'+next.time);setOpen(false);}}/>}</>;
}
