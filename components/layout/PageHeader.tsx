'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { GlobalSearchTrigger } from './GlobalSearchTrigger';
import { operationalBackTarget, requestOperationalLeave } from '@/lib/native/navigation';

interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  /** Marcas que o formulário usa para reconhecer o botão de sair. */
  backAttrs?: Record<`data-${string}`, string>;
  to: string;
  onBack?: () => void;
  action?: ReactNode;
  eyebrow?: string;
  tone?: 'emerald'|'sky'|'amber'|'rose'|'violet';
  backLabel?:string;
  root?:boolean;
  rootDescription?:string;
  /** Telas com busca própria não repetem a busca global no cabeçalho. */
  globalSearch?:boolean;
  /** Dentro de uma barra que já separa e espaça o topo. */
  bare?:boolean;
}

export function PageHeader({ title, subtitle, to, onBack, action, eyebrow, tone='emerald',backLabel='Voltar',root=false,rootDescription,globalSearch=true,backAttrs,bare=false }: PageHeaderProps) {
  const router = useRouter();

  if(root)return action?<div className={`flex items-center gap-2 ${rootDescription?'min-h-11 flex-wrap justify-between':'justify-end'}`}>{rootDescription&&<span className="text-xs font-bold text-zinc-400">{rootDescription}</span>}{action}</div>:null;
  return (
    <div className={`flex flex-wrap items-center gap-3 ${bare?'':'mb-3 border-b border-zinc-800/80 pb-3 pt-1 [.dfl-page>&]:mb-0'}`}>
      {!root&&<button
        type="button"
        {...backAttrs}
        onClick={() => onBack ? onBack() : requestOperationalLeave(()=>router.replace(operationalBackTarget(window.location.pathname, window.location.search) || to))}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-zinc-300 transition active:scale-95"
        aria-label={backLabel}
      >
        <ChevronLeft size={22} />
      </button>}

      <div className="min-w-[min(7.5rem,30vw)] flex-1">
        {eyebrow&&<p className={`mb-0.5 break-words text-[11px] font-bold ${{emerald:"text-emerald-400",sky:"text-sky-300",amber:"text-amber-400",rose:"text-rose-400",violet:"text-violet-300"}[tone]}`}>{eyebrow}</p>}
        <h1 className="break-words font-heading text-base font-bold leading-tight text-zinc-50 sm:text-lg">
          {title}
        </h1>
        {subtitle && (
          <div className="mt-0.5 break-words text-xs text-zinc-400">{subtitle}</div>
        )}
      </div>
      {globalSearch&&<GlobalSearchTrigger/>}
      {action&&<div className="ml-auto shrink-0">{action}</div>}
    </div>
  );
}
