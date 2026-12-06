'use client';

import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

import { TemporalSelectionSheet,temporalTouch } from '@/components/ui/TemporalSelectionSheet';

interface Props {
  selectedDate: Date;
  selectedDateKey: string;
  datesWithOperation: Set<string>;
  onPrevious: () => void;
  onNext: () => void;
  onSelect: (date: Date) => void;
}

const TZ = 'America/Sao_Paulo';

function keyOf(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function fromKey(key: string) {
  return new Date(`${key}T12:00:00-03:00`);
}

function label(date: Date) {
  const today = keyOf(new Date());
  if (keyOf(date) === today) return 'Hoje';
  return date.toLocaleDateString('pt-BR', {
    timeZone: TZ,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function OperationalDatePicker({
  selectedDate,
  selectedDateKey,
  datesWithOperation,
  onPrevious,
  onNext,
  onSelect,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="grid grid-cols-[40px_minmax(0,1fr)_40px] items-center rounded-[22px] border border-zinc-800 bg-zinc-900/45 p-1.5">
        <button type="button" onClick={()=>{temporalTouch();onPrevious();}} className="flex h-9 w-9 items-center justify-center rounded-2xl text-zinc-400 active:scale-90" aria-label="Dia anterior">
          <ChevronLeft size={18} />
        </button>
        <button
          type="button" onClick={()=>{temporalTouch();setOpen(true);}}
          className="min-w-0 rounded-2xl px-3 py-2 text-center active:bg-zinc-800/60"
        >
          <span className="flex items-center justify-center gap-2 text-sm font-black text-zinc-100">
            <CalendarDays size={15} className="text-emerald-400" />
            {label(selectedDate)}
          </span>
          <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-600">
            toque para escolher a data
          </span>
        </button>
        <button type="button" onClick={()=>{temporalTouch();onNext();}} className="flex h-9 w-9 items-center justify-center rounded-2xl text-zinc-400 active:scale-90" aria-label="Próximo dia">
          <ChevronRight size={18} />
        </button>
      </div>

      {open&&<TemporalSelectionSheet title="Calendário operacional" mode="date" instantDate date={selectedDateKey} markedDates={datesWithOperation} todayKey={keyOf(new Date())} onClose={()=>setOpen(false)} onApply={({date})=>{onSelect(fromKey(date));setOpen(false);}}/>}
    </>
  );
}
