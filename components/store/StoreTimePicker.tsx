'use client';
import { TemporalSelectionSheet } from '@/components/ui/TemporalSelectionSheet';
interface StoreTimePickerProps{
  field:'start'|'end';hour:string;minute:string;
  onConfirm:(value:{hour:string;minute:string})=>void;onClose:()=>void;
}
export function StoreTimePicker({field,hour,minute,onConfirm,onClose}:StoreTimePickerProps){
  return <TemporalSelectionSheet title={'Horário de '+(field==='start'?'início':'término')} mode="time" time={hour+':'+minute} onClose={onClose} onApply={({time})=>{const [hour,minute]=time.split(':');onConfirm({hour,minute});}}/>;
}
