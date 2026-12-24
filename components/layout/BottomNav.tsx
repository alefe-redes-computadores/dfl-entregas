// components/layout/BottomNav.tsx
'use client';

import {
  ChartNoAxesCombined,
  Bike,
  House,
  PackagePlus,
  Boxes,
  ShoppingCart,
  ClipboardList,
  Plus,
  Store,
  UserPlus,
  MoreHorizontal,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {useOperationalDialog} from '@/hooks/useOperationalDialog';
import { requestOperationalLeave, withCurrentOperationalReturnTo } from '@/lib/native/navigation';
import { siteInboxProjection } from '@/lib/operation/siteInboxPolicy';
import { useAppStore } from '@/store/useAppStore';

const NAV_ITEMS = [
  { href: '/', label: 'Início', icon: House },
  { href: '/loja', label: 'Loja', icon: Store },
  { href: '__fab__', label: 'Adicionar', icon: Plus },
  { href: '/relatorios', label: 'Relatórios', icon: ChartNoAxesCombined },
  { href: '/mais', label: 'Mais', icon: MoreHorizontal },
] as const;

const STORE_LISTS = ['/loja/caixa-de-entrada','/entregas','/rotas','/estoque','/clientes','/motoboys','/equipe','/despesas','/confirmacoes'];

// Estas telas já têm o botão de adicionar no topo; o central repetiria a mesma ação.
const HEADER_HAS_ADD = ['/entregas','/rotas','/clientes','/motoboys','/despesas','/equipe'];

type AddMode =
  | { kind: 'direct'; href: string; label: string }
  | { kind: 'sheet'; label: string; options: Array<{ href: string; label: string; description: string; icon: typeof Plus; tone: 'sky' | 'emerald' | 'violet' | 'amber' }> }
  | null;

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [showAddSheet, setShowAddSheet] = useState(false);
  // A folha não fica aberta após navegação; Escape fecha sem trocar de tela.
  useEffect(() => { setShowAddSheet(false); }, [pathname]);
  const sheetRef=useRef<HTMLDivElement>(null);
  useOperationalDialog(sheetRef,()=>setShowAddSheet(false),{enabled:showAddSheet,priority:100});
  // Backlog persistido nas Deliveries; badge nao depende de memoria de aviso local.
  const deliveries = useAppStore(state => state.deliveries);
  const siteUnread = useMemo(() => siteInboxProjection(deliveries).total, [deliveries]);

  const addMode: AddMode =
    (pathname === '/estoque' || pathname.startsWith('/estoque/compras') || pathname.startsWith('/estoque/catalogo'))
      ? { kind: 'sheet', label: 'Estoque e compras', options: [
          { href: '/estoque/novo', label: 'Novo produto', description: 'Cadastrar produto e apresentações', icon: Boxes, tone: 'emerald' },
          { href: '/estoque/compras', label: 'Montar compra', description: 'Planejar e registrar compras', icon: ShoppingCart, tone: 'amber' },
          { href: '/estoque/contagem', label: 'Contagem física', description: 'Conferir o saldo do estoque', icon: ClipboardList, tone: 'sky' },
        ] }
      : pathname === '/abastecimentos'
        ? { kind: 'direct', href: '/abastecimentos/novo', label: 'Nova compra' }
        : pathname === '/entregas'
          ? { kind: 'direct', href: '/entregas/nova', label: 'Nova entrega' }
          : pathname === '/rotas'
            ? { kind: 'direct', href: '/rotas/nova', label: 'Nova rota' }
            : pathname === '/clientes'
              ? { kind: 'direct', href: '/clientes/novo', label: 'Novo cliente' }
              : pathname === '/motoboys'
                ? { kind: 'direct', href: '/motoboys/novo', label: 'Novo entregador' }
                : pathname === '/despesas'
                  ? { kind: 'direct', href: '/despesas/novo', label: 'Nova despesa' }
                  : pathname === '/confirmacoes'
                    ? { kind: 'direct', href: '/confirmacoes?add=1', label: 'Nova pendência iFood' }
                    : pathname === '/equipe'
                      ? {
                          kind: 'sheet',
                          label: 'Adicionar pessoa',
                          options: [
                            {
                              href: '/equipe?add=interno',
                              label: 'Integrante da loja',
                              description: 'Administração, cozinha, atendimento ou compras',
                              icon: UserPlus,
                              tone: 'violet',
                            },
                            {
                              href: '/motoboys/novo',
                              label: 'Entregador / motoboy',
                              description: 'Cadastro, regra de pagamento e acerto',
                              icon: Bike,
                              tone: 'sky',
                            },
                          ],
                        }
                      : ['/','/relatorios','/mais'].includes(pathname)
                        ? {
                            kind: 'sheet',
                            label: 'Adicionar',
                            options: [
                              {
                                href:
                                  '/rotas/nova',
                                label: 'Adicionar rota',
                                description: 'Abrir uma nova rota de entrega',
                                icon: Bike,
                                tone: 'sky',
                              },
                              {
                                href:
                                  '/entregas/nova',
                                label: 'Adicionar entrega',
                                description: 'Lançar um pedido em uma rota aberta',
                                icon: PackagePlus,
                                tone: 'emerald',
                              },

                            ],
                          }
                        : pathname === '/loja'
                          ? { kind: 'sheet', label: 'Operação da loja', options: [
                              { href: '/loja/caixa-de-entrada', label: 'Caixa de entrada', description: 'Conferir pedidos recebidos do Site, iFood e 99Food', icon: ClipboardList, tone: 'sky' },
                              { href: '/entregas/nova', label: 'Novo pedido', description: 'Registrar venda e definir a entrega', icon: PackagePlus, tone: 'emerald' },
                              { href: '/estoque/compras', label: 'Montar compra', description: 'Conferir e planejar reposição de estoque', icon: ShoppingCart, tone: 'amber' },
                            ] }
                          : null;

  const handleAdd = () => {
    if (!addMode) return;
    if (addMode.kind === 'direct') {
      requestOperationalLeave(()=>router.push(withCurrentOperationalReturnTo(addMode.href,true)));
      return;
    }
    setShowAddSheet(true);
  };

  // Páginas internas de consulta mantêm a área principal destacada; formulários e fichas ficam focados.
  const path = pathname.replace(/\/$/,'')||'/';
  const section = ['/','/loja','/relatorios','/mais'].includes(path) ? path
    : STORE_LISTS.includes(path) ? '/loja'
    : path.startsWith('/mais/') ? '/mais' : null;
  if (!section) return null;

  return (
    <>
      <nav data-dfl-bottom-nav="true" aria-label="Navegação principal" className="dfl-fixed-width safe-bottom pointer-events-none fixed bottom-0 left-1/2 z-40 -translate-x-1/2 bg-zinc-950 px-3 pb-1 pt-1">
        <div className="pointer-events-auto mx-auto flex w-full items-center justify-between rounded-[28px] border border-white/[.08] bg-[#12161c] px-2 py-1.5">
          {NAV_ITEMS.filter((item) => item.href !== '__fab__' || (Boolean(addMode) && !HEADER_HAS_ADD.includes(path))).map((item) => {
            const Icon = item.icon;
            const isFab = item.href === '__fab__';
            const isActive = !isFab && section === item.href;

            if (isFab) {
              return (
                <div key={item.label} className="flex flex-1 flex-col items-center">
                  <button
                    type="button"
                    onClick={handleAdd}
                    aria-label={addMode?.label || 'Adicionar'}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-300 text-zinc-950 transition-transform active:scale-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200"
                  >
                    <Icon size={22} strokeWidth={2.2} />
                  </button>
                  <span aria-hidden="true" className="h-[15px]" />
                </div>
              );
            }

            return (
              <button
                key={item.label}
                type="button"
                onClick={() => requestOperationalLeave(()=>router.push(item.href))}
                aria-current={isActive ? 'page' : undefined}
                className={clsx(
                  'mx-0.5 flex min-h-[59px] min-w-0 flex-1 flex-col items-center justify-center rounded-2xl text-[11px] leading-[15px] transition active:bg-white/[.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400',
                  isActive ? 'font-medium text-emerald-300' : 'font-normal text-slate-400',
                )}
              >
                <span className={clsx('relative grid h-11 w-11 place-items-center rounded-full', isActive && 'bg-emerald-400/[.12]')}>
                  <Icon size={22} strokeWidth={item.href === '/mais' ? 2.5 : isActive ? 1.9 : 1.6} />
                  {siteUnread > 0 && item.href === '/loja' && (
                    <b className="absolute right-0 -top-1 grid min-w-[17px] place-items-center rounded-full border-2 border-zinc-950 bg-amber-400 px-1 text-[7px] leading-[13px] text-zinc-950">
                      {siteUnread > 9 ? '9+' : siteUnread}
                    </b>
                  )}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showAddSheet && addMode?.kind === 'sheet' && (
        <div
          className="fixed inset-0 z-[100] flex items-end bg-black/75 backdrop-blur-sm"
          role="presentation"
          onClick={() => setShowAddSheet(false)}
        >
          <div
            ref={sheetRef}
            className="dfl-bottom-sheet safe-bottom mx-auto w-full max-w-md max-h-[min(85dvh,720px)] overflow-y-auto overscroll-contain rounded-t-[28px] p-5 pb-7"
            role="dialog"
            aria-modal="true"
            aria-label={addMode.label}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-5 h-1.5 w-12 rounded-full bg-zinc-700" />
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-lg font-bold text-zinc-100">{addMode.label}</h2>
              <button type="button" onClick={() => setShowAddSheet(false)} aria-label="Fechar opções" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-200 active:scale-95">×</button>
            </div>

            <div className="mt-3 space-y-1">
              {addMode.options.map((option) => {
                const OptionIcon = option.icon;
                const tone = { sky: 'text-sky-300', emerald: 'text-emerald-300', amber: 'text-amber-300', violet: 'text-violet-300' }[option.tone];
                return (
                  <button
                    key={option.href}
                    type="button"
                    onClick={() => {
                      setShowAddSheet(false);
                      requestOperationalLeave(()=>router.push(withCurrentOperationalReturnTo(option.href,true)));
                    }}
                    className="flex min-h-14 w-full items-center gap-3.5 rounded-2xl px-1 py-2 text-left transition active:bg-white/[.04]"
                  >
                    <span className={clsx('grid h-11 w-11 shrink-0 place-items-center', tone)}>
                      <OptionIcon size={21} strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0">
                      <strong className="block text-sm font-medium text-zinc-100">{option.label}</strong>
                      <span className="mt-0.5 block text-[11px] text-zinc-400">
                        {option.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
