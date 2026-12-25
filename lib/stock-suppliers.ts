// lib/stock-suppliers.ts
import type { StockSupplierType } from '@/types';

export const STOCK_SUPPLIER_TYPE_LABELS: Record<StockSupplierType, string> = {
  supermercado: 'Supermercado / atacadista', embalagens: 'Embalagens', acougue: 'Açougue',
  gas: 'Gás', hortifruti: 'Hortifrúti', distribuidor: 'Distribuidor', padaria: 'Padaria / panificação', motoboy: 'Motoboy / entrega', outro: 'Outro',
};

export const STOCK_SUPPLIER_STYLE: Record<StockSupplierType, { icon: string; className: string }> = {
  supermercado: { icon: 'shopping-cart', className: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  embalagens: { icon: 'package', className: 'text-teal-400 bg-teal-500/10 border-teal-500/20' },
  acougue: { icon: 'beef', className: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
  gas: { icon: 'flame', className: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20' },
  hortifruti: { icon: 'leaf', className: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  distribuidor: { icon: 'truck', className: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
  padaria: { icon: 'bread', className: 'text-orange-400 bg-orange-500/10 border-orange-500/20' },
  motoboy: { icon: 'bike', className: 'text-sky-400 bg-sky-500/10 border-sky-500/20' },
  outro: { icon: 'store', className: 'text-zinc-400 bg-zinc-800 border-zinc-700' },
};

/** Só para exibição: um cadastro sem tipo ("Outro") ganha o símbolo que o próprio nome indica. O tipo salvo não muda. */
export function supplierVisualType(type?: StockSupplierType, name?: string): StockSupplierType {
  if (type && type !== 'outro' && STOCK_SUPPLIER_STYLE[type]) return type;
  const value = (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/padaria|panificadora|\bpaes\b/.test(value)) return 'padaria';
  if (/acougue|frigorifico|carnes/.test(value)) return 'acougue';
  if (/\bgas\b|ultragaz|liquigas/.test(value)) return 'gas';
  if (/hortifruti|sacolao|verdur|horta/.test(value)) return 'hortifruti';
  if (/embalage|descartave/.test(value)) return 'embalagens';
  if (/supermercado|mercado|atacad|mercearia/.test(value)) return 'supermercado';
  if (/distribuidor|distribuidora|bebidas/.test(value)) return 'distribuidor';
  return 'outro';
}
