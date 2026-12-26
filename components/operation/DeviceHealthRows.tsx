'use client';

import { useEffect, useState } from 'react';
import { Database, HardDrive, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { readWriteJournal, WRITE_JOURNAL_EVENT } from '@/lib/operation/operational-write-journal';

const megabytes = (bytes: number) => `${(bytes / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

/** V70: dados locais, armazenamento e proteção na mesma tela, só com o que o aparelho informa. */
export function DeviceHealthRows() {
  const uid = useAppStore(s => s.user?.uid);
  const hydrated = useAppStore(s => s.hasHydrated);
  const [pending, setPending] = useState<number | null>(null);
  const [space, setSpace] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    const read = () => setPending(uid ? readWriteJournal(uid).filter(entry => entry.status === 'pending' || entry.status === 'unverified').length : null);
    read();
    window.addEventListener(WRITE_JOURNAL_EVENT, read);
    return () => window.removeEventListener(WRITE_JOURNAL_EVENT, read);
  }, [uid]);

  useEffect(() => {
    let live = true;
    void navigator.storage?.estimate?.().then(value => { if (live && value.usage !== undefined && value.quota) setSpace(`${megabytes(value.usage)} de ${megabytes(value.quota)}`); }).catch(() => {});
    void navigator.storage?.persisted?.().then(value => { if (live) setPersisted(value); }).catch(() => {});
    return () => { live = false; };
  }, []);

  const rows: Array<{ icon: LucideIcon; title: string; value: string; tone: string }> = [
    { icon: Database, title: 'Dados neste aparelho', value: !hydrated ? 'Carregando' : pending ? `${pending} sem confirmação` : 'Carregados', tone: pending ? 'text-amber-300' : 'text-emerald-300' },
    { icon: HardDrive, title: 'Armazenamento', value: space ?? 'Não informado pelo aparelho', tone: 'text-zinc-300' },
    { icon: ShieldCheck, title: 'Proteção contra limpeza automática', value: persisted === null ? 'Não informado pelo aparelho' : persisted ? 'Ativa' : 'Não ativa', tone: persisted ? 'text-emerald-300' : 'text-zinc-400' },
  ];

  return (
    <section aria-label="Neste aparelho" className="mt-3 divide-y divide-zinc-800 rounded-2xl bg-zinc-900/45 px-3">
      {rows.map(({ icon: Icon, title, value, tone }) => (
        <div key={title} className="flex min-h-14 items-center gap-3">
          <Icon size={17} className="shrink-0 text-sky-300" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-xs font-semibold text-zinc-200">{title}</span>
          <span className={`text-right text-[11px] font-semibold ${tone}`}>{value}</span>
        </div>
      ))}
    </section>
  );
}
