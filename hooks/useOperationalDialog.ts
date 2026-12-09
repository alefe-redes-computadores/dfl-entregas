'use client';
import {useEffect,useRef,type RefObject} from 'react';

type Entry={panel:HTMLElement;priority:number;previous:HTMLElement|null;close:()=>void};
const entries:Entry[]=[];
let previousOverflow='';
const visible=(el:HTMLElement)=>el.isConnected&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
const focusable=(panel:HTMLElement)=>Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])')).filter(el=>visible(el)&&el.tabIndex>=0&&!el.closest('[inert]'));
function top(){
 let result:Entry|undefined;
 for(const entry of entries)if(visible(entry.panel)&&(!result||entry.priority>=result.priority))result=entry;
 return result;
}
// Do not steal Escape from a higher unmanaged legacy overlay.
function layer(el:HTMLElement){let z=0;for(let p:HTMLElement|null=el;p&&p!==document.body;p=p.parentElement){const n=Number(getComputedStyle(p).zIndex);if(Number.isFinite(n))z=Math.max(z,n);}return z;}
function active(){
 const entry=top();if(!entry)return;
 const overlays=Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).filter(visible);
 if(overlays.some(el=>el!==entry.panel&&!entry.panel.contains(el)&&!entries.some(e=>e.panel===el)&&layer(el)>entry.priority))return;
 return entry;
}
function back(event:Event){const entry=active();if(!entry)return;event.preventDefault();event.stopImmediatePropagation();entry.close();}
function key(event:KeyboardEvent){
 const entry=active();if(!entry)return;
 if(event.key==='Escape'){back(event);return;}
 if(event.key!=='Tab')return;
 const items=focusable(entry.panel);if(!items.length){event.preventDefault();return;}
 const current=document.activeElement,first=items[0],last=items.at(-1)!;
 if(!entry.panel.contains(current)||(event.shiftKey&&current===first)||(!event.shiftKey&&current===last)){event.preventDefault();(event.shiftKey?last:first).focus({preventScroll:true});}
}
/** One focus/scroll/back lifecycle for migrated sheets. Escape and dfl:native-back-request
 * close only the uppermost eligible surface, without committing its draft. */
export function useOperationalDialog(panel:RefObject<HTMLElement|null>,onClose:()=>void,options:{enabled?:boolean;priority:number;initialFocus?:RefObject<HTMLElement|null>}){
 const close=useRef(onClose);close.current=onClose;
 const {enabled=true,priority,initialFocus}=options;
 useEffect(()=>{
  const element=panel.current;if(!enabled||!element)return;
  const entry:Entry={panel:element,priority,previous:document.activeElement instanceof HTMLElement?document.activeElement:null,close:()=>close.current()};
  if(!entries.length){previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';window.addEventListener('keydown',key,true);window.addEventListener('dfl:native-back-request',back,true);}
  entries.push(entry);
  if(top()===entry)(initialFocus?.current||focusable(element)[0])?.focus({preventScroll:true});
  return()=>{
   const wasTop=top()===entry||!entry.panel.isConnected&&entries.at(-1)===entry;
   const index=entries.indexOf(entry);if(index>=0)entries.splice(index,1);
   if(!entries.length){document.body.style.overflow=previousOverflow;window.removeEventListener('keydown',key,true);window.removeEventListener('dfl:native-back-request',back,true);}
   if(wasTop){const next=top();if(entry.previous?.isConnected&&(!next||next.panel.contains(entry.previous)))entry.previous.focus({preventScroll:true});else if(next)focusable(next.panel)[0]?.focus({preventScroll:true});}
  };
 },[panel,enabled,priority,initialFocus]);
}
