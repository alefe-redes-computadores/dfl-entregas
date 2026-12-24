'use client';

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import { CalendarDays, Check, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Clock3, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { brClockToHHMM, brDateToIso, isoDateToBr, maskBrDate } from '@/lib/operation/premium-temporal';

const pad=(n:number)=>String(n).padStart(2,'0');
const dateKey=(d:Date)=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const timeKey=(d:Date)=>pad(d.getHours())+':'+pad(d.getMinutes());
export function temporalTouch(){
  if(Capacitor.isNativePlatform()) void Haptics.impact({style:ImpactStyle.Light}).catch(()=>undefined);
}
type Props={
  title:string; mode:'date'|'time'|'datetime'; date?:string; time?:string;
  markedDates?:Set<string>; todayKey?:string; instantDate?:boolean; onClose:()=>void;
  onApply:(value:{date:string;time:string})=>void;
  /** Para fatos já ocorridos: não oferece "Amanhã" nem dia futuro. */
  pastOnly?:boolean;
};
export function TemporalSelectionSheet({title,mode,date,time,markedDates,todayKey,instantDate=false,onClose,onApply,pastOnly=false}:Props){
  const now=new Date(),today=todayKey||dateKey(now);
  const [selected,setSelected]=useState(()=>isoDateToBr(date||'')?date!:today);
  const [clock,setClock]=useState(()=>brClockToHHMM(time||'')?time!:timeKey(now));
  const [month,setMonth]=useState(()=>new Date(Number(selected.slice(0,4)),Number(selected.slice(5,7))-1,1,12));
  const [hour,minute]=clock.split(':');
  const setPart=(part:'hour'|'minute',value:string)=>{const v=value.replace(/\D/g,'').slice(0,2);setClock(part==='hour'?v+':'+minute:hour+':'+v);};
  const adjust=(part:'hour'|'minute',step:number)=>{const max=part==='hour'?24:60;const v=part==='hour'?hour:minute;setPart(part,pad((Number(v||0)+step+max)%max));};
  const exactClock=/^\d{1,2}:\d{1,2}$/.test(clock)&&Number(hour)<24&&Number(minute)<60?pad(Number(hour))+':'+pad(Number(minute)):'';
  const [typed,setTyped]=useState<string|null>(null);
  // DS01/DS03: em "data e horário" cada parte tem sua aba; o horário nunca fica sob um calendário.
  const [tab,setTab]=useState<'time'|'date'>('time');
  const showDate=mode==='date'||(mode==='datetime'&&tab==='date'),showTime=mode==='time'||(mode==='datetime'&&tab==='time');
  const showMonth=(key:string)=>setMonth(new Date(Number(key.slice(0,4)),Number(key.slice(5,7))-1,1,12));
  // Ajuste relativo atravessa hora e meia-noite sem sair de 00:00–23:59.
  const shift=(delta:number)=>{const total=(Number(hour||0)*60+Number(minute||0)+delta+1440)%1440;setClock(pad(Math.floor(total/60))+':'+pad(total%60));};
  const dayFromToday=(offset:number)=>{const d=new Date(Number(today.slice(0,4)),Number(today.slice(5,7))-1,Number(today.slice(8,10))+offset,12);return dateKey(d);};
  const pickDay=(key:string)=>{if(instantDate&&mode==='date'){onApply({date:key,time:clock});return;}setSelected(key);showMonth(key);setTyped(null);};
  const panel=useRef<HTMLElement>(null),closeRef=useRef<HTMLButtonElement>(null);
  // Shared lifecycle owns Escape and dfl:native-back-request without applying changes.
  useOperationalDialog(panel,onClose,{priority:200,initialFocus:closeRef});
  if(typeof document==='undefined')return null;
  const choose=(action:()=>void)=>{temporalTouch();action();};
  const year=month.getFullYear(),m=month.getMonth();
  const start=new Date(year,m,1,12).getDay(),length=new Date(year,m+1,0,12).getDate();
  const cells=Array.from({length:Math.ceil((start+length)/7)*7},(_,i)=>i-start+1);
  const valid=Boolean(isoDateToBr(selected)&&(!pastOnly||selected<=today)&&(mode==='date'||brClockToHHMM(exactClock)));
  const button='grid min-h-10 place-items-center rounded-xl border border-transparent bg-zinc-900 text-xs font-bold text-zinc-300 transition active:scale-95 focus-visible:outline-amber-300';
  const choice=(active:boolean)=>button+(active?' !border-sky-400/60 !bg-sky-400 !text-zinc-950':' hover:bg-zinc-800');
  return createPortal(<div className="dfl-temporal-overlay fixed inset-0 z-[200] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section ref={panel} role="dialog" aria-modal="true" aria-label={title} className="dfl-temporal-sheet w-full max-w-md overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-700/80 bg-zinc-950 p-4 shadow-2xl">
      <div className="mb-4 flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-500/10 text-sky-300">{mode==='time'?<Clock3 size={22}/>:<CalendarDays size={22}/>}</span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold text-zinc-500">Selecionar {mode==='date'?'data':mode==='time'?'horário':'data e horário'}</p><h2 className="font-heading text-lg font-black text-zinc-100">{title}</h2></div><button ref={closeRef} type="button" aria-label="Fechar" onClick={onClose} className="dfl-icon-button"><X size={18}/></button></div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {mode!=='time'&&([['Hoje',0],['Ontem',-1],['Amanhã',1]] as const).filter(([,offset])=>!pastOnly||offset<=0).map(([label,offset])=><button key={label} type="button" aria-pressed={selected===dayFromToday(offset)} className={'min-h-11 rounded-full px-4 text-xs font-bold '+(selected===dayFromToday(offset)?'bg-zinc-800 text-zinc-50':'text-zinc-400')} onClick={()=>choose(()=>pickDay(dayFromToday(offset)))}>{label}</button>)}
        {mode!=='date'&&<button type="button" className="ml-auto flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-sky-300" onClick={()=>choose(()=>setClock(timeKey(new Date())))}><Clock3 size={14}/>Agora</button>}
      </div>
      <div data-temporal-selected="true" className="mb-4 flex items-baseline justify-between gap-3 rounded-2xl bg-sky-500/[.08] p-3.5"><span className="text-xs text-zinc-400">{mode==='date'?'Data selecionada':mode==='time'?'Horário selecionado':'Selecionado'}</span><strong className="font-heading text-xl font-black tabular-nums text-sky-300">{mode!=='time'&&isoDateToBr(selected)}{mode==='datetime'?' · ':''}{mode!=='date'&&clock}</strong></div>
      {mode==='datetime'&&<div role="tablist" aria-label="Parte a ajustar" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-zinc-900 p-1">{([['time','Horário'],['date','Data']] as const).map(([key,label])=><button key={key} type="button" role="tab" aria-selected={tab===key} className={'min-h-11 rounded-full text-xs font-bold '+(tab===key?'bg-zinc-700 text-zinc-50':'text-zinc-400')} onClick={()=>choose(()=>setTab(key))}>{label}</button>)}</div>}
      {showDate&&<div className="space-y-2">
        <div className="flex items-center justify-between gap-2"><button type="button" aria-label="Mês anterior" disabled={year===2000&&m===0} onClick={()=>choose(()=>setMonth(new Date(year,m-1,1,12)))} className="dfl-icon-button disabled:opacity-30"><ChevronLeft size={19}/></button><h3 className="text-sm font-black first-letter:uppercase text-zinc-200">{month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</h3><button type="button" aria-label="Próximo mês" disabled={year===2099&&m===11} onClick={()=>choose(()=>setMonth(new Date(year,m+1,1,12)))} className="dfl-icon-button disabled:opacity-30"><ChevronRight size={19}/></button></div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-zinc-500">{['D','S','T','Q','Q','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">{cells.map((day,i)=>{if(day<1||day>length)return <span key={'blank-'+i}/>;const key=year+'-'+pad(m+1)+'-'+pad(day);const active=key===selected;return <button type="button" key={key} disabled={pastOnly&&key>today} aria-label={isoDateToBr(key)} aria-pressed={active} aria-current={key===today?'date':undefined} className={choice(active)+' relative disabled:opacity-30 '+(key===today&&!active?'!border-sky-400/50':'')} onClick={()=>choose(()=>pickDay(key))}>{day}{markedDates?.has(key)&&<span className={'absolute bottom-1 h-1 w-1 rounded-full '+(active?'bg-zinc-950':'bg-sky-400')}/>}</button>;})}</div>
        {markedDates&&<p className="text-center text-[10px] text-zinc-500">Ponto azul · operação registrada</p>}
        {typed===null?<button type="button" className="flex min-h-11 w-full items-center justify-between text-xs font-bold text-zinc-300" onClick={()=>setTyped(isoDateToBr(selected))}>Digitar data manualmente<ChevronRight size={16}/></button>
          :<input aria-label="Data digitada" autoFocus inputMode="numeric" placeholder="dd/mm/aaaa" maxLength={10} value={typed} onChange={e=>{const next=maskBrDate(e.target.value);setTyped(next);const iso=brDateToIso(next);if(iso){setSelected(iso);showMonth(iso);}}} className="min-h-12 w-full rounded-2xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-bold tabular-nums text-zinc-100 outline-none focus:border-sky-400"/>}
      </div>}
      {showTime&&<div className="space-y-3">
        <div className="flex items-center justify-center gap-3">{(['hour','minute'] as const).map((part,i)=><div key={part} className="contents">{i===1&&<span className="text-3xl font-black text-zinc-500">:</span>}<div className="flex min-w-0 flex-1 flex-col items-center gap-1"><label htmlFor={'dfl-clock-'+part} className="text-xs font-bold text-zinc-400">{part==='hour'?'Hora':'Minuto'}</label><button type="button" aria-label={part==='hour'?'Aumentar hora':'Aumentar minuto'} className="dfl-icon-button" onClick={()=>choose(()=>adjust(part,1))}><ChevronUp size={20}/></button><input id={'dfl-clock-'+part} aria-label={part==='hour'?'Hora':'Minuto'} inputMode="numeric" maxLength={2} value={part==='hour'?hour:minute} onFocus={e=>e.target.select()} onChange={e=>setPart(part,e.target.value)} onBlur={()=>{const v=part==='hour'?hour:minute;if(v&&Number(v)<(part==='hour'?24:60))setPart(part,pad(Number(v)));}} className="w-full min-w-0 rounded-2xl border border-amber-400/30 bg-zinc-900 py-3 text-center text-3xl font-black tabular-nums text-amber-200"/><button type="button" aria-label={part==='hour'?'Diminuir hora':'Diminuir minuto'} className="dfl-icon-button" onClick={()=>choose(()=>adjust(part,-1))}><ChevronDown size={20}/></button></div></div>)}</div>
        <p className="text-xs font-bold text-zinc-400">Minutos rápidos</p><div className="grid grid-cols-4 gap-2">{['00','15','30','45'].map(v=><button key={v} type="button" aria-label={'Minuto '+v} aria-pressed={minute===v} className={choice(minute===v)+' !min-h-12 !text-sm'} onClick={()=>choose(()=>setPart('minute',v))}>{v}</button>)}</div>
        <div className="flex flex-wrap justify-center gap-1.5">{[-30,-15,-5,5,15,30].map(delta=><button key={delta} type="button" aria-label={(delta<0?'Voltar ':'Avançar ')+Math.abs(delta)+' minutos'} className="min-h-10 rounded-full border border-zinc-700 px-3 text-xs font-bold text-zinc-300 active:scale-95" onClick={()=>choose(()=>shift(delta))}>{delta>0?'+':'−'}{Math.abs(delta)} min</button>)}</div>
      </div>}
      {!(instantDate&&mode==='date')&&<button type="button" disabled={!valid} onClick={()=>choose(()=>onApply({date:selected,time:exactClock||clock}))} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-sky-400 text-sm font-black text-zinc-950 active:scale-[.98] disabled:opacity-40"><Check size={18}/>Confirmar {mode==='date'?'data':mode==='time'?'horário':'data e horário'}</button>}
    </section>
  </div>,document.body);
}
