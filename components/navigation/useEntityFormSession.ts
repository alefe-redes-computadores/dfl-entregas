'use client';
import {useRef} from 'react';
import {toast} from '@/lib/operational-toast';
import {useOperationalDraftGuard} from '@/components/navigation/OperationalDraftGuard';

/** Mounted draft is authoritative until explicit save/discard. A refreshed record
 * never silently overwrites fields. Local revision conflicts are conservative;
 * backend transaction guards remain responsible for cross-device write races. */
export function useEntityFormSession({fallback,busy=false,label,record,values}:{fallback:string;busy?:boolean;label:string;record:unknown;values:unknown}){
 const initialValues=useRef(JSON.stringify(values));
 const initialRecord=useRef(JSON.stringify(record));
 const lock=useRef(false);
 const dirty=initialValues.current!==JSON.stringify(values);
 const conflict=initialRecord.current!==JSON.stringify(record);
 const guard=useOperationalDraftGuard(fallback,busy,{label,dirty});
 const tryBegin=()=>{if(lock.current||busy)return false;if(conflict){toast.error('Cadastro atualizado em outro fluxo. Preserve seu rascunho e reabra a ficha antes de salvar.');return false;}lock.current=true;return true;};
 const end=()=>{lock.current=false;};
 return {guard,conflict,tryBegin,end};
}
