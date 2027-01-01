'use client';
import { useRouter } from 'next/navigation';

/** Ordem v2: uma só gestão de pessoas, com duas visões do mesmo cadastro. */
export function PeopleViews({ current }: { current: 'todas' | 'motoboys' }) {
  const router = useRouter();
  const views = [['todas', 'Todas as pessoas', '/equipe'], ['motoboys', 'Motoboys e acertos', '/motoboys']] as const;
  return <nav aria-label="Visões de pessoas" className="grid grid-cols-2 gap-1 rounded-2xl bg-zinc-900/70 p-1">
    {views.map(([key, label, href]) => <button key={key} type="button" aria-current={current === key ? 'page' : undefined}
      onClick={() => { if (current !== key) router.replace(href); }}
      className={`min-h-11 rounded-xl text-xs font-bold ${current === key ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400'}`}>{label}</button>)}
  </nav>;
}
