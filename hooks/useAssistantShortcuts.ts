'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  ASSISTANT_SHORTCUTS_STORAGE_KEY,
  EMPTY_ASSISTANT_SHORTCUTS,
  createAssistantShortcutStore,
  rememberAssistantShortcut,
  toggleAssistantFavorite,
  type AssistantShortcutId,
} from '@/lib/operation/assistant-shortcuts';

/** One device preference authority, shared by Home and the global palette. */
const store=createAssistantShortcutStore(()=>window.localStorage);
let subscribers=0;
const onStorage=(event:StorageEvent)=>{if(event.key===null||event.key===ASSISTANT_SHORTCUTS_STORAGE_KEY)store.refresh();};
const subscribe=(listener:()=>void)=>{
 if(subscribers++===0)window.addEventListener('storage',onStorage);
 const release=store.subscribe(listener);
 return()=>{release();if(--subscribers===0)window.removeEventListener('storage',onStorage);};
};
const serverSnapshot=()=>EMPTY_ASSISTANT_SHORTCUTS;

export function useAssistantShortcuts(){
 const shortcuts=useSyncExternalStore(subscribe,store.getSnapshot,serverSnapshot);
 const toggleFavorite=useCallback((id:AssistantShortcutId)=>store.change(state=>toggleAssistantFavorite(state,id)),[]);
 const remember=useCallback((id:AssistantShortcutId)=>store.change(state=>rememberAssistantShortcut(state,id)),[]);
 return {shortcuts,toggleFavorite,remember};
}
