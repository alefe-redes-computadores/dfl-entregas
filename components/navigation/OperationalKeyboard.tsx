'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {keyboardOcclusion,fieldScrollDelta} from '@/lib/operation/form-viewport-policy';

/** P0: IME correction is bounded by actual focus and viewport geometry.
 * Never react to visualViewport.scroll: scrolling is an output, not a new input.
 * Navigation owns a fresh controller; there is no cross-page scroll feedback.
 */
export function OperationalKeyboard(){
 const pathname=usePathname();
 useEffect(()=>{
   const root=document.documentElement,viewport=window.visualViewport;
   let baseline=Math.max(viewport?.height??innerHeight,root.clientHeight),frame=0;
   let lastField:HTMLElement|null=null,lastGeometry='',attempts=0;
   const clear=()=>{if(root.dataset.dflKeyboard!=='closed')root.dataset.dflKeyboard='closed';if(root.style.getPropertyValue('--dfl-keyboard-occlusion')!=='0px')root.style.setProperty('--dfl-keyboard-occlusion','0px');};
   clear();
   const editable=()=>{
     const el=document.activeElement;
     return el instanceof HTMLElement && el.isConnected && el.getClientRects().length>0 && el.matches('textarea:not([readonly]):not([disabled]),input:not([readonly]):not([disabled]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]):not([type=submit]):not([type=hidden]),[contenteditable=true]')?el:null;
   };
   const update=()=>{
     frame=0;
     if(location.pathname.replace(/\/+$/,'')!==pathname.replace(/\/+$/,'')){clear();return;}
     const el=editable(),height=viewport?.height??innerHeight,offset=viewport?.offsetTop??0;
     baseline=Math.max(baseline,height);
     const mobile=root.dataset.dflPlatform==='android'||window.matchMedia('(pointer: coarse)').matches;
     if(!mobile&&!el)baseline=height;
     const state=keyboardOcclusion(root.clientHeight,height,offset,baseline,Boolean(el)&&mobile);
     if(!el||!state.open){clear();lastField=null;lastGeometry='';attempts=0;return;}
     if(root.dataset.dflKeyboard!=='open')root.dataset.dflKeyboard='open';
     const occlusion=state.occlusion+'px';
     if(root.style.getPropertyValue('--dfl-keyboard-occlusion')!==occlusion)root.style.setProperty('--dfl-keyboard-occlusion',occlusion);
     if(lastField!==el){lastField=el;lastGeometry='';attempts=0;}
     const geometry=Math.round(height/8)+'|'+Math.round(root.clientHeight/8);
     // At most four adjustments per focus; ignore duplicate resize events.
     if(geometry===lastGeometry||attempts>=4)return;
     lastGeometry=geometry;attempts++;
     const header=document.querySelector('header.safe-top')?.getBoundingClientRect();
     const top=Math.max(offset,header&&header.top<=offset+8?header.bottom:offset);
     const bottom=offset+height;
     if(fieldScrollDelta(el.getBoundingClientRect(),{top,bottom}))el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
   };
   const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
   const onFocus=()=>{lastGeometry='';attempts=0;schedule();};
   const reset=()=>{baseline=viewport?.height??innerHeight;lastGeometry='';attempts=0;schedule();};
   document.addEventListener('focusin',onFocus);document.addEventListener('focusout',schedule);
   viewport?.addEventListener('resize',schedule);
   window.addEventListener('resize',schedule);window.addEventListener('orientationchange',reset);
   window.addEventListener('dfl:app-foreground',schedule);schedule();
   return()=>{if(frame)cancelAnimationFrame(frame);document.removeEventListener('focusin',onFocus);document.removeEventListener('focusout',schedule);viewport?.removeEventListener('resize',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('orientationchange',reset);window.removeEventListener('dfl:app-foreground',schedule);clear();};
 },[pathname]);
 return null;
}
