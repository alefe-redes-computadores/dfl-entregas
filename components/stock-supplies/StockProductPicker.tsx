'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Boxes,
  Check,
  ChevronDown,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { toast } from '@/lib/operational-toast';

import { useAppStore } from '@/store/useAppStore';
import { stockLevel } from '@/lib/stock';
import { rankStockProducts } from '@/lib/stock-search';
import { formatStockQuantity } from '@/lib/stock-quantity';
import { SUPPLY_UNIT_LABELS } from '@/lib/stock-supply';
import { StockCategoryPicker } from '@/components/stock/StockCategoryPicker';
import { canonicalStockCategory, stockCategoryOrder, suggestStockCategory } from '@/lib/stock-categories';
import { canonicalStockProductName } from '@/lib/stock-product-identity';
import type {
  StockProduct,
  StockSupplyUnit,
} from '@/types';

const units = Object.entries(
  SUPPLY_UNIT_LABELS,
) as [StockSupplyUnit, string][];

export function StockProductPicker({
  products,
  value,
  onChange,
  invalid = false,
  draftIncoming = {},
  preferredProductIds = [],
  supplierLabel,
  initialQuery,
  initialUnit,
}: {
  products: StockProduct[];
  value?: string;
  onChange: (value: string) => void | boolean;
  invalid?: boolean;
  draftIncoming?: Record<string, number>;
  preferredProductIds?: string[];
  supplierLabel?: string;
  initialQuery?:string;
  initialUnit?:StockSupplyUnit;
}) {
  const addStockProduct = useAppStore(
    (state) => state.addStockProduct,
  );
  const allProducts = useAppStore(
    (state) => state.stockProducts,
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [visibleViewport, setVisibleViewport] = useState<{ height: number; offsetTop: number } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const readViewport = () => setVisibleViewport({
      height: Math.max(180, viewport.height),
      offsetTop: Math.max(0, viewport.offsetTop),
    });
    readViewport();
    viewport.addEventListener('resize', readViewport);
    viewport.addEventListener('scroll', readViewport);
    return () => {
      viewport.removeEventListener('resize', readViewport);
      viewport.removeEventListener('scroll', readViewport);
    };
  }, [open]);
  useEffect(() => { if (open && query.trim()) dialogRef.current?.scrollTo({ top: 0, behavior: 'instant' }); }, [open, query]);
  const [showOtherProducts, setShowOtherProducts] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(30);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Mercearia');
  const [unit, setUnit] =
    useState<StockSupplyUnit>('un');
  const [busy, setBusy] = useState(false);
  // A trava síncrona cobre dois toques antes de React atualizar o botão.
  const createBusyRef = useRef(false);

  const selected =
    allProducts.find((product) => product.id === value) ||
    products.find((product) => product.id === value);

  const preferredSectionLabel = supplierLabel
    ? `Comprados em ${supplierLabel}`
    : 'Comprados neste fornecedor';

  const projectedQuantity = (product: StockProduct) =>
    product.current_quantity + (draftIncoming[product.id] || 0);

  const preferredRank = useMemo(
    () =>
      new Map(
        preferredProductIds.map(
          (id, index) => [id, index] as const,
        ),
      ),
    [preferredProductIds],
  );

  const filtered = useMemo(
    () =>
      [...rankStockProducts(products, query)]
        .sort((a, b) => {
          const aRank = preferredRank.get(a.id);
          const bRank = preferredRank.get(b.id);

          if (aRank !== undefined && bRank === undefined) return -1;
          if (aRank === undefined && bRank !== undefined) return 1;
          if (aRank !== undefined && bRank !== undefined) {
            return aRank - bRank;
          }

          return a.name.localeCompare(b.name, 'pt-BR');
        }),
    [preferredRank, products, query],
  );

  // Produto que existe mas não pode ser escolhido aqui: dizer o motivo em vez de "não encontrado".
  const unavailable = useMemo(() => query.trim()
    ? rankStockProducts(allProducts, query).filter((product) => !products.some((item) => item.id === product.id)).slice(0, 3)
    : [], [allProducts, products, query]);

  const visibleFiltered = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const remainingCount = Math.max(0, filtered.length - visibleFiltered.length);
  const displaySections = useMemo(() => {
    const groupByCategory = (items: StockProduct[]) =>
      Object.entries(
        items.reduce<Record<string, StockProduct[]>>(
          (all, product) => {
            const key = canonicalStockCategory(
              product.category,
            );

            (all[key] ||= []).push(product);
            return all;
          },
          {},
        ),
      )
        .map(
          ([categoryName, items]) =>
            [
              categoryName,
              [...items].sort((a, b) =>
                a.name.localeCompare(b.name, 'pt-BR'),
              ),
            ] as [string, StockProduct[]],
        )
        .sort(
          ([a], [b]) =>
            stockCategoryOrder(a) -
              stockCategoryOrder(b) ||
            a.localeCompare(b, 'pt-BR'),
        );

    const preferred = visibleFiltered.filter((product) =>
      preferredRank.has(product.id),
    );

    const others = visibleFiltered.filter(
      (product) => !preferredRank.has(product.id),
    );

    // Quando o usuário está buscando, nunca espalhar os resultados entre
    // categorias ou privilegiados: lista alfabética única, fácil de encontrar.
    if (query.trim()) {
      return [{ key: 'all' as const, label: null,
        groups: [['Resultados da busca', [...visibleFiltered].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))] as [string, StockProduct[]]],
      }];
    }
    if (!preferred.length) {
      return [
        {
          key: 'all' as const,
          label: null,
          groups: groupByCategory(visibleFiltered),
        },
      ];
    }

    return [
      {
        key: 'preferred' as const,
        label: preferredSectionLabel,
        groups: groupByCategory(preferred),
      },
      ...(others.length
        ? [
            {
              key: 'others' as const,
              label: 'Outros produtos',
              groups: groupByCategory(others),
            },
          ]
        : []),
    ];
  }, [
    visibleFiltered,
    preferredRank,
    preferredSectionLabel,
    query,
  ]);

  const canCreate =
    query.trim().length >= 2 &&
    !allProducts.some(
      (product) =>
        canonicalStockProductName(product.name) === canonicalStockProductName(query),
    );

  const create = async () => {
    if (createBusyRef.current) return;
    const clean = (name || query).trim();

    if (clean.length < 2) {
      toast.error('Informe o nome do produto.');
      return;
    }

    // Revalidar no envio: a busca pode ter mudado enquanto o modal esteve aberto.
    if (allProducts.some(product => canonicalStockProductName(product.name) === canonicalStockProductName(clean))) {
      toast.error('Já existe um produto com esse nome. Selecione-o na lista.');
      setCreating(false);
      setQuery(clean);
      setVisibleLimit(30);
      return;
    }
    createBusyRef.current = true;
    setBusy(true);

    try {
      const now = new Date().toISOString();

      const product: StockProduct = {
        id: `stock-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}`,
        name: clean,
        category: category.trim() || undefined,
        unit,
        current_quantity: 0,
        minimum_quantity: 0,
        ideal_quantity: 0,
        active: true,
        created_at: now,
        updated_at: now,
      };

      await addStockProduct(product);
      const linked=onChange(product.id)!==false;

      setOpen(false);
      setCreating(false);
      setQuery('');
      setName('');

      toast.success(
        linked?'Produto cadastrado e vinculado à compra.':'Produto cadastrado. Revise a unidade para vincular à compra.',
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível cadastrar o produto.',
      );
    } finally {
      createBusyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setShowOtherProducts(false);
          setVisibleLimit(30);
          if(initialQuery)setQuery(initialQuery);
          if(initialUnit)setUnit(initialUnit);
          setOpen(true);
        }}
        data-invalid={invalid ? 'true' : undefined}
        className={`mt-1 flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-zinc-900 px-4 py-3 text-left ${
          invalid
            ? 'border-red-500/70'
            : 'border-zinc-800'
        }`}
      >
        <Boxes
          size={17}
          className={
            invalid ? 'text-red-400' : 'text-amber-400'
          }
        />
        <span className="min-w-0 flex-1">
          <b
            className={`block truncate text-sm ${
              selected
                ? 'text-zinc-200'
                : 'text-zinc-500'
            }`}
          >
            {selected?.name || 'Selecionar produto'}
          </b>

          {selected && (
            <small className="mt-0.5 block text-[9px] text-zinc-600">
              {formatStockQuantity(
                selected.current_quantity,
                selected.unit,
              )}{' '}
              em estoque físico · custo médio{' '}
              {(selected.average_cost || 0).toLocaleString(
                'pt-BR',
                {
                  style: 'currency',
                  currency: 'BRL',
                },
              )}
            </small>
          )}
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setOpen(false);
            }
          }}
          onKeyDown={(event) => { if (event.key === 'Escape' && !busy) { setOpen(false); setCreating(false); } }}
          role="presentation"
          style={visibleViewport ? { top: `${visibleViewport.offsetTop}px`, bottom: 'auto', height: `${visibleViewport.height}px`, maxHeight: `${visibleViewport.height}px` } : undefined}
          className="fixed inset-0 z-[120] flex max-h-[100dvh] items-end justify-center overflow-y-auto overscroll-contain bg-black/85 px-2 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-md sm:items-center sm:px-4"
        >
          <div ref={dialogRef} style={visibleViewport ? { maxHeight: `${Math.max(150, visibleViewport.height - 24)}px` } : undefined} role="dialog" aria-modal="true" aria-label={creating ? 'Cadastrar produto de estoque' : 'Selecionar produto de estoque'} className="mx-auto max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[30px] border border-zinc-700 bg-zinc-950 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[30px]">
            <div className="sticky top-0 z-10 -mx-1 flex justify-between gap-3 bg-zinc-950/95 px-1 pb-3 backdrop-blur">
              <div>
                <h3 className="font-heading text-lg font-black text-zinc-100">
                  {creating
                    ? 'Cadastrar produto'
                    : 'Selecionar produto'}
                </h3>
                <p className="text-xs text-zinc-600">
                  {creating
                    ? 'Será salvo no estoque e selecionado agora.'
                    : 'Saldo e custo aparecem antes de adicionar.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (busy) return;
                  if (creating) {
                    setCreating(false);
                  } else {
                    setOpen(false);
                  }
                }}
                aria-label={creating ? "Voltar para seleção de produtos" : "Fechar seleção de produtos"}
                disabled={busy}
                className="grid h-11 w-11 place-items-center rounded-full bg-zinc-900 text-zinc-300 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {!creating ? (
              <>
                <div className="relative mt-4">
                  <Search
                    size={16}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600"
                  />
                  <input
                    autoFocus
                    value={query}
                    onChange={(event) => { setQuery(event.target.value); setVisibleLimit(30); }}
                    aria-label="Buscar produto ativo para compra"
                    placeholder="Buscar produto ativo"
                    className="h-12 w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-11 pr-3 text-sm text-zinc-100 outline-none focus:border-amber-500"
                  />
                </div>

                {canCreate && filtered.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setName(query.trim());
                      setCategory(suggestStockCategory(query.trim()));
                      setCreating(true);
                    }}
                    className="mt-3 flex w-full items-center gap-3 rounded-xl border border-dashed border-amber-500/35 bg-amber-500/[.05] p-3 text-left text-sm font-black text-amber-300"
                  >
                    <Plus size={18} />
                    Cadastrar “{query.trim()}”
                  </button>
                )}

                <p className="mt-2 text-[9px] leading-relaxed text-zinc-600">
                  Produtos arquivados não entram em novas compras. Se não
                  encontrar um item, você pode cadastrá-lo aqui.
                </p>

                {filtered.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-center">
                    <p className="text-sm font-bold text-zinc-400">
                      {unavailable.length ? 'Produto já cadastrado' : 'Nenhum produto encontrado'}
                    </p>
                    {unavailable.length ? unavailable.map((product) => (
                      <p key={product.id} className="mt-1 text-[11px] text-zinc-400">
                        {product.name} {product.active ? 'já está nesta compra.' : 'está arquivado. Reative em Estoque para usar.'}
                      </p>
                    )) : (
                      <p className="mt-1 text-[10px] text-zinc-600">
                        Ajuste a busca ou cadastre um novo produto.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 space-y-5">
                    {displaySections.map((section) => {
                      const isOthers =
                        section.key === 'others';

                      const expanded =
                        !isOthers ||
                        Boolean(query.trim()) ||
                        showOtherProducts;

                      const sectionCount =
                        section.groups.reduce(
                          (total, [, items]) =>
                            total + items.length,
                          0,
                        );

                      return (
                        <section key={section.key}>
                          {section.label &&
                            (isOthers ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setShowOtherProducts(
                                    (value) => !value,
                                  )
                                }
                                className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/45 px-3 py-3 text-left"
                              >
                                <span>
                                  <b className="block text-[10px] font-black text-zinc-400">
                                    Outros produtos
                                  </b>
                                  <small className="mt-0.5 block text-[9px] text-zinc-600">
                                    {sectionCount}{' '}
                                    {sectionCount === 1
                                      ? 'produto disponível'
                                      : 'produtos disponíveis'}
                                  </small>
                                </span>

                                <ChevronDown
                                  size={16}
                                  className={`text-zinc-500 transition-transform ${
                                    expanded
                                      ? 'rotate-180'
                                      : ''
                                  }`}
                                />
                              </button>
                            ) : (
                              <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[.04] px-3 py-2.5">
                                <p className="text-[10px] font-black text-emerald-300">
                                  {section.label}
                                </p>
                                <p className="mt-0.5 text-[9px] text-zinc-600">
                                  {sectionCount}{' '}
                                  {sectionCount === 1
                                    ? 'produto recorrente'
                                    : 'produtos recorrentes'}
                                </p>
                              </div>
                            ))}

                          {expanded && (
                            <div
                              className={`space-y-4 ${
                                section.label
                                  ? 'mt-3'
                                  : ''
                              }`}
                            >
                              {section.groups.map(
                                ([categoryName, items]) => (
                                  <div key={categoryName}>
                                    <p className="mb-2 text-[9px] font-black text-zinc-600">
                                      {categoryName}
                                    </p>

                                    <div className="space-y-2">
                                      {items.map(
                                        (product) => {
                                          const level =
                                            stockLevel(
                                              product,
                                            );

                                          return (
                                            <button
                                              type="button"
                                              key={
                                                product.id
                                              }
                                              onClick={() => {
                                                onChange(
                                                  product.id,
                                                );
                                                setOpen(
                                                  false,
                                                );
                                                setQuery(
                                                  '',
                                                );
                                              }}
                                              className="flex w-full items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/55 p-3 text-left"
                                            >
                                              <span
                                                className={`h-9 w-1 rounded-full ${
                                                  level ===
                                                  'zero'
                                                    ? 'bg-red-500'
                                                    : level ===
                                                        'baixo'
                                                      ? 'bg-amber-500'
                                                      : 'bg-emerald-500'
                                                }`}
                                              />

                                              <span className="min-w-0 flex-1">
                                                <b className="block truncate text-sm text-zinc-200">
                                                  {
                                                    product.name
                                                  }
                                                </b>

                                                <small className="block text-[9px] text-zinc-600">
                                                  {formatStockQuantity(
                                                    projectedQuantity(
                                                      product,
                                                    ),
                                                    product.unit,
                                                  )}{' '}
                                                  {draftIncoming[product.id]>0?'projetado nesta compra':'em estoque físico'} · custo{' '}
                                                  {(
                                                    product.average_cost ||
                                                    0
                                                  ).toLocaleString(
                                                    'pt-BR',
                                                    {
                                                      style:
                                                        'currency',
                                                      currency:
                                                        'BRL',
                                                    },
                                                  )}
                                                  /
                                                  {SUPPLY_UNIT_LABELS[
                                                    product
                                                      .unit
                                                  ].toLocaleLowerCase(
                                                    'pt-BR',
                                                  )}
                                                </small>
                                              </span>

                                              {value ===
                                                product.id && (
                                                <Check
                                                  size={
                                                    16
                                                  }
                                                  className="text-emerald-400"
                                                />
                                              )}
                                            </button>
                                          );
                                        },
                                      )}
                                    </div>
                                  </div>
                                ),
                              )}
                            </div>
                          )}
                        </section>
                      );
                    })}
                    {remainingCount > 0 && (
                      <button type="button" onClick={() => setVisibleLimit(limit => limit + 30)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/50 px-3 text-xs font-bold text-zinc-300 active:bg-zinc-800">
                        Ver mais {Math.min(30, remainingCount)} · {visibleFiltered.length} de {filtered.length} {filtered.length===1?'produto':'produtos'}
                        <ChevronDown size={15} />
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="mt-5 space-y-4">
                <label className="block text-xs font-bold text-zinc-400">
                  Produto
                  <input
                    autoFocus
                    value={name}
                    onChange={(event) =>
                      setName(event.target.value)
                    }
                    className="mt-2 h-14 w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-4 text-base font-semibold text-zinc-100 outline-none focus:border-amber-500"
                  />
                </label>

                <label className="block text-xs font-bold text-zinc-400">
                  Categoria
                  <StockCategoryPicker
                    value={category}
                    onChange={setCategory}
                  />
                </label>

                <div>
                  <p className="mb-2 text-xs font-bold text-zinc-400">
                    Unidade de controle
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {units.map(([key, label]) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setUnit(key)}
                        className={`min-h-12 rounded-2xl border px-3.5 py-2.5 text-xs font-bold ${
                          unit === key
                            ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                            : 'border-zinc-800 text-zinc-500'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={create}
                  className="h-14 w-full px-4 text-sm rounded-2xl bg-amber-500 font-bold text-zinc-950 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                >
                  {busy
                    ? 'Cadastrando...'
                    : 'Cadastrar e usar na compra'}
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
