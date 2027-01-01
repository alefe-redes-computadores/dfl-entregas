'use client';

/** Autoridade única de ícone e cor para categorias e produtos (fornecedores seguem a mesma paleta em lib/stock-suppliers). */
import {
  Apple, Beef, Beer, Citrus, Coffee, CookingPot, Carrot, Croissant, CupSoda, Drumstick, Droplet, Egg, Fish, Flame,
  GlassWater, Ham, Hand, LeafyGreen, Milk, Package, Salad, Sandwich, Scroll, Shapes, ShoppingBag, ShoppingBasket,
  Snowflake, SprayCan, Wheat, type LucideIcon,
} from 'lucide-react';
import { canonicalStockCategory, stockCategoryVisualClasses } from '@/lib/stock-categories';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'Açougue': Beef, 'Frios': Ham, 'Congelados': Snowflake, 'Mercearia': ShoppingBasket,
  'Padaria / Panificação': Croissant, 'Hortifrúti': Carrot, 'Bebidas': CupSoda, 'Molhos e condimentos': CookingPot,
  'Embalagens': Package, 'Limpeza e higiene': SprayCan, 'Gás': Flame,
};

/** Só refina quando o nome diz algo que a categoria não diz; a cor continua a da categoria. */
const PRODUCT_ICONS: [RegExp, LucideIcon][] = [
  [/\bsacola/, ShoppingBag], [/\bcopo/, CupSoda], [/\bluva/, Hand], [/guardanapo|papel/, Scroll],
  [/hamburgueira|embalagem|marmita|\bcaixa/, Package], [/pao|bisnaga/, Sandwich],
  [/frango|coxa|asa\b/, Drumstick], [/peixe|tilapia|atum|sardinha/, Fish], [/\bovos?\b/, Egg],
  [/\bleite|requeijao|iogurte|creme de leite/, Milk], [/bacon|presunto|apresuntado|salame|mortadela/, Ham],
  [/alface|couve|rucula|cebolinha|salsinha|cheiro.verde/, LeafyGreen], [/tomate|cebola|pimentao|vinagrete/, Salad],
  [/batata|cenoura|mandioca/, Carrot], [/limao|laranja/, Citrus], [/\bfruta|banana|maca\b|abacaxi/, Apple],
  [/cerveja|chopp/, Beer], [/\bagua\b|\bagua mineral/, GlassWater], [/\bcafe\b/, Coffee],
  [/\boleo|azeite/, Droplet], [/milho|farinha|trigo/, Wheat],
];

const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');

export function stockCategoryGlyph(category?: string): LucideIcon {
  return CATEGORY_ICONS[canonicalStockCategory(category)] || Shapes;
}

export function stockProductGlyph(name?: string, category?: string): LucideIcon {
  const value = norm(name || '');
  const canonical = canonicalStockCategory(category);
  // Embalagem, limpeza e gás: o nome do alimento citado não muda a natureza do item.
  const fixed = canonical === 'Limpeza e higiene' || canonical === 'Gás' || canonical === 'Molhos e condimentos' || canonical === 'Bebidas';
  const rules = canonical === 'Embalagens' ? PRODUCT_ICONS.slice(0, 5) : fixed ? [] : PRODUCT_ICONS;
  return rules.find(([pattern]) => pattern.test(value))?.[1]
    || (canonical === 'Bebidas' && /\bagua/.test(value) ? GlassWater : canonical === 'Bebidas' && /cerveja/.test(value) ? Beer : stockCategoryGlyph(category));
}

export function StockProductTile({ name, category, size = 'md' }: { name?: string; category?: string; size?: 'sm' | 'md' }) {
  const Icon = stockProductGlyph(name, category);
  return (
    <span data-stock-product-icon aria-hidden="true" className={`grid shrink-0 place-items-center border ${stockCategoryVisualClasses(category)} ${size === 'sm' ? 'h-8 w-8 rounded-[10px]' : 'h-10 w-10 rounded-xl'}`}>
      <Icon size={size === 'sm' ? 15 : 18} strokeWidth={1.9} />
    </span>
  );
}
