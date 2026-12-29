// lib/stock.ts
import type { StockProduct, StockMovement } from '@/types';

const safe=(value?:number)=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:0;

export const stockLevel=(product:StockProduct)=>product.current_quantity<=0?'zero':product.current_quantity<=product.minimum_quantity?'baixo':'ok';

export const stockProductValue=(product:StockProduct)=>
  Number((safe(product.current_quantity)*safe(product.average_cost)).toFixed(2));

export const stockValue=(products:StockProduct[])=>
  Number(products.reduce((sum,product)=>sum+stockProductValue(product),0).toFixed(2));

export const replenishmentTarget=(product:StockProduct)=>
  Math.max(product.minimum_quantity,product.ideal_quantity||0);

export const purchaseSuggestion=(product:StockProduct)=>
  Math.max(0,replenishmentTarget(product)-Math.max(0,product.current_quantity));

export const recentMovements=(items:StockMovement[],productId:string)=>
  items.filter(item=>item.product_id===productId)
    .sort((a,b)=>new Date(b.occurred_at).getTime()-new Date(a.occurred_at).getTime());

/** Shared alert and filter predicate; zero balances qualify only when a positive minimum is configured. */
/**
 * Autoridade única de ativo × arquivado, aplicada em toda porta de entrada dos produtos:
 * arquivado é só o que foi marcado assim (inclusive marcas legadas 'false'/0); produto
 * antigo sem a marca continua escolhível (GR09). Só leitura: nada é gravado nem reativado.
 */
export const readStockProduct=(p:StockProduct):StockProduct=>typeof p.active==='boolean'?p:{...p,active:!(['false',0] as unknown[]).includes(p.active)};
export const stockBelowConfiguredMinimum=(p:StockProduct)=>p.active&&Number.isFinite(p.minimum_quantity)&&p.minimum_quantity>0&&p.current_quantity<p.minimum_quantity;

/** Valor de estoque sem custo conhecido não é zero: diz o que falta. */
export function stockValueLabel(products: readonly StockProduct[], money: (value: number) => string): string {
  const held = products.filter(product => readStockProduct(product).active && product.current_quantity > 0);
  const uncosted = held.filter(product => !((product.average_cost ?? 0) > 0)).length;
  if (held.length && uncosted === held.length) return 'Sem custo informado';
  const value = money(stockValue([...products]));
  return uncosted ? `${value} · ${uncosted} sem custo` : value;
}
