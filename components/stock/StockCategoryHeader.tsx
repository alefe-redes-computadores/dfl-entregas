import { stockCategoryGlyph } from '@/components/stock/SemanticIcon';
import { stockCategoryVisualClasses } from '@/lib/stock-categories';

/** Cabeçalho único de categoria nos seletores: ícone, nome, cor e contagem real. Fica fixo enquanto a categoria rola. */
export function StockCategoryHeader({ category, count, top = 'top-14' }: { category: string; count: number; top?: string }) {
  const Icon = stockCategoryGlyph(category);
  const [, , tone] = stockCategoryVisualClasses(category).split(' ');
  return <h4 data-stock-category={category} className={`sticky ${top} z-[5] flex items-center gap-2 bg-zinc-950 py-2 text-[13px] font-bold ${tone}`}>
    <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
    <span className="min-w-0 truncate">{category}</span>
    <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-white/[.08]" />
    <span className="shrink-0 text-xs font-medium tabular-nums text-zinc-400">{count} {count === 1 ? 'produto' : 'produtos'}</span>
  </h4>;
}
