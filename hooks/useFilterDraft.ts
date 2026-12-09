'use client';
import {useState} from 'react';
/** A sheet edits a private draft. Apply alone commits the current selection;
 * Escape, backdrop, Android Back and Cancel leave the live list untouched. */
export function useFilterDraft<T extends object>(applied:T){
 const [draft,setDraft]=useState<T|null>(null);
 return {
  open:draft!==null,
  dirty:draft!==null&&(Object.keys(applied) as (keyof T)[]).some(key=>!Object.is(draft[key],applied[key])),
  value:draft??applied,
  begin:()=>setDraft({...applied}),
  cancel:()=>setDraft(null),
  patch:(change:Partial<T>|((current:T)=>Partial<T>))=>setDraft(current=>current===null?null:{...current,...(typeof change==='function'?change(current):change)}),
  apply:(commit:(next:T)=>void)=>{if(draft===null)return;commit(draft);setDraft(null);},
 };
}
