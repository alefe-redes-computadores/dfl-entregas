'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {keyboardOcclusion,fieldScrollDelta} from '@/lib/operation/form-viewport-policy';

/** Single viewport authority. No polling, no delayed focus scroll after navigation. */
export function OperationalKeyboard(){
 const pathname=usePathname();
 useEffect(()=>{
   const root=document.documentElement,viewport=window.visualViewport;
   let baseline=viewport?.height??innerHeight,frame=0;
   const editable=()=>{
     const el=document.activeElement;
     return el instanceof HTMLElement && el.matches('textarea:not([readonly]),input:not([readonly]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=hidden]),[contenteditable=true]')?el:null;
   };
   const update=()=>{
     frame=0;
     const el=editable(),height=viewport?.height??innerHeight,offset=viewport?.offsetTop??0;
     // Keep the last full mobile viewport across focus hand-offs while the IME is still open.
     baseline=Math.max(baseline,height);
     const mobile=document.documentElement.dataset.dflPlatform==='android'||window.matchMedia('(pointer: coarse)').matches;
     if(!mobile&&!el)baseline=height;
     const state=keyboardOcclusion(root.clientHeight,height,offset,baseline,Boolean(el)&&mobile);
     root.dataset.dflKeyboard=state.open?'open':'closed';
     root.style.setProperty('--dfl-keyboard-occlusion',state.occlusion+'px');
     if(!el||!state.open||!el.isConnected)return;
     const header=document.querySelector('header.safe-top')?.getBoundingClientRect();
     const top=Math.max(offset,header&&header.top<=offset+8?header.bottom:offset);
     const bottom=offset+height;
     const rect=el.getBoundingClientRect();
     if(!fieldScrollDelta(rect,{top,bottom}))return;
     // scrollIntoView includes nested scrollable dialogs. A residual viewport
     // offset is corrected only when the field remains obscured.
     el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
     const delta=fieldScrollDelta(el.getBoundingClientRect(),{top,bottom});
     if(delta)window.scrollBy({top:delta,behavior:'instant'});
   };
   const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
   const reset=()=>{baseline=viewport?.height??innerHeight;schedule();};
   document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);
   // Native finger scrolling must never trigger a competing programmatic scroll.
   // Reposition only on actual keyboard resize or focus changes.
   viewport?.addEventListener('resize',schedule);
   window.addEventListener('resize',schedule);window.addEventListener('orientationchange',reset);
   schedule();
   return()=>{if(frame)cancelAnimationFrame(frame);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);viewport?.removeEventListener('resize',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('orientationchange',reset);delete root.dataset.dflKeyboard;root.style.removeProperty('--dfl-keyboard-occlusion');};
 },[pathname]);
 return null;
}
