'use client';
import { TemporalSelectionSheet } from '@/components/ui/TemporalSelectionSheet';
import { dateKey } from '@/lib/operational-time';
export function OperationalCalendar({selected,onSelect,onClose,markedDates}:{selected:string;onSelect:(key:string)=>void;onClose:()=>void;markedDates:Set<string>}){
  return <TemporalSelectionSheet title="Calendário da loja" mode="date" instantDate date={selected} markedDates={markedDates} todayKey={dateKey(new Date())} onClose={onClose} onApply={({date})=>onSelect(date)}/>;
}
