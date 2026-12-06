'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { brClockToHHMM, isoDateToBr } from '@/lib/operation/premium-temporal';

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
};
export function TemporalSelectionSheet({title,mode,date,time,markedDates,todayKey,instantDate=false,onClose,onApply}:Props){
  const now=new Date(),today=todayKey||dateKey(now);
  const [selected,setSelected]=useState(()=>isoDateToBr(date||'')?date!:today);
  const [clock,setClock]=useState(()=>brClockToHHMM(time||'')?time!:timeKey(now));
  const [month,setMonth]=useState(()=>new Date(Number(selected.slice(0,4)),Number(selected.slice(5,7))-1,1,12));
  const [hour,minute]=clock.split(':');
  const panel=useRef<HTMLElement>(null),closeRef=useRef<HTMLButtonElement>(null);
  const close=useRef(onClose);close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    closeRef.current?.focus({preventScroll:true});
    const back=(e:Event)=>{e.preventDefault();e.stopImmediatePropagation();close.current();};
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){back(e);return;}
      if(e.key!=='Tab')return;
      const buttons=Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])')||[]);
      const first=buttons[0],last=buttons[buttons.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    };
    window.addEventListener('keydown',key,true);
    window.addEventListener('dfl:native-back-request',back,true);
    return()=>{window.removeEventListener('keydown',key,true);window.removeEventListener('dfl:native-back-request',back,true);document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[]);
  if(typeof document==='undefined')return null;
  const choose=(action:()=>void)=>{temporalTouch();action();};
  const year=month.getFullYear(),m=month.getMonth();
  const start=new Date(year,m,1,12).getDay(),length=new Date(year,m+1,0,12).getDate();
  const cells=Array.from({length:Math.ceil((start+length)/7)*7},(_,i)=>i-start+1);
  const valid=Boolean(isoDateToBr(selected)&&brClockToHHMM(clock));
  const button='grid min-h-10 place-items-center rounded-xl border border-transparent bg-zinc-900 text-xs font-bold text-zinc-300 transition active:scale-95 focus-visible:outline-amber-300';
  const choice=(active:boolean)=>button+(active?' !border-amber-400/60 !bg-amber-400 !text-zinc-950':' hover:bg-zinc-800');
  return createPortal(<div className="dfl-temporal-overlay fixed inset-0 z-[200] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section ref={panel} role="dialog" aria-modal="true" aria-label={title} className="dfl-temporal-sheet w-full max-w-md overflow-y-auto overscroll-contain rounded-[26px] border border-zinc-700/80 bg-zinc-950 p-4 shadow-2xl">
      <div className="mb-4 flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-400/10 text-amber-300">{mode==='time'?<Clock3 size={22}/>:<CalendarDays size={22}/>}</span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Selecionar {mode==='date'?'data':mode==='time'?'horário':'data e horário'}</p><h2 className="font-heading text-lg font-black text-zinc-100">{title}</h2></div><button ref={closeRef} type="button" aria-label="Fechar" onClick={onClose} className="dfl-icon-button"><X size={18}/></button></div>
      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-amber-400/15 bg-amber-400/[.055] p-3"><div className="font-heading text-xl font-black tabular-nums text-amber-200">{mode!=='time'&&isoDateToBr(selected)}{mode==='datetime'?' · ':''}{mode!=='date'&&clock}</div><button type="button" onClick={()=>choose(()=>{const d=new Date();if(instantDate&&mode==='date'){onApply({date:today,time:clock});return;}setSelected(today);setClock(timeKey(d));setMonth(new Date(Number(today.slice(0,4)),Number(today.slice(5,7))-1,1,12));})} className="flex min-h-10 items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-bold text-zinc-200"><Clock3 size={14}/>{mode==='date'?'Hoje':'Agora'}</button></div>
      {mode!=='time'&&<div className="space-y-2">
        <div className="flex items-center justify-between gap-2"><button type="button" aria-label="Mês anterior" disabled={year===2000&&m===0} onClick={()=>choose(()=>setMonth(new Date(year,m-1,1,12)))} className="dfl-icon-button disabled:opacity-30"><ChevronLeft size={19}/></button><h3 className="text-sm font-black capitalize text-zinc-200">{month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</h3><button type="button" aria-label="Próximo mês" disabled={year===2099&&m===11} onClick={()=>choose(()=>setMonth(new Date(year,m+1,1,12)))} className="dfl-icon-button disabled:opacity-30"><ChevronRight size={19}/></button></div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-zinc-500">{['D','S','T','Q','Q','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">{cells.map((day,i)=>{if(day<1||day>length)return <span key={'blank-'+i}/>;const key=year+'-'+pad(m+1)+'-'+pad(day);const active=key===selected;return <button type="button" key={key} aria-label={isoDateToBr(key)} aria-pressed={active} aria-current={key===today?'date':undefined} className={choice(active)+' relative '+(key===today&&!active?'!border-amber-400/50':'')} onClick={()=>choose(()=>{if(instantDate&&mode==='date')onApply({date:key,time:clock});else setSelected(key);})}>{day}{markedDates?.has(key)&&<span className={'absolute bottom-1 h-1 w-1 rounded-full '+(active?'bg-zinc-950':'bg-sky-400')}/>}</button>;})}</div>
        {markedDates&&<p className="text-center text-[10px] text-zinc-500">Ponto azul · operação registrada</p>}
      </div>}
      {mode!=='date'&&<div className="mt-4 grid grid-cols-2 gap-3">
        {[{label:'Hora',values:24,active:hour,update:(v:string)=>setClock(v+':'+minute)},{label:'Minuto',values:60,active:minute,update:(v:string)=>setClock(hour+':'+v)}].map(group=><div key={group.label} className="min-w-0"><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">{group.label}</p><div className="grid max-h-36 grid-cols-3 gap-1 overflow-y-auto overscroll-contain rounded-xl pr-1">{Array.from({length:group.values},(_,i)=>pad(i)).map(v=><button key={v} type="button" aria-label={group.label+' '+v} aria-pressed={group.active===v} onClick={()=>choose(()=>group.update(v))} className={choice(group.active===v)}>{v}</button>)}</div></div>)}
      </div>}
      {!(instantDate&&mode==='date')&&<button type="button" disabled={!valid} onClick={()=>choose(()=>onApply({date:selected,time:clock}))} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-sm font-black text-zinc-950 active:scale-[.98] disabled:opacity-40"><Check size={18}/>Confirmar {mode==='date'?'data':mode==='time'?'horário':'data e horário'}</button>}
    </section>
  </div>,document.body);
}
